import { defineStore } from "pinia";
import { computed, ref, toRaw, watch } from "vue";
import type { AppData, Step, Todo, TodoGroup } from "../types";
import { KEYS, createDebouncedSaver, readKey } from "../services/storage";
import { TODO_CHANGED, notify, onNotify } from "../services/stateSync";

/** 持久化结构：theme 由 ui store 单独存放 */
type PersistedData = Omit<AppData, "theme">;

/** 群组配色循环表 */
export const GROUP_COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

/** 首次运行时的默认数据（每次使用都复制，避免污染常量） */
function seedGroups(): TodoGroup[] {
  return [
    { id: 1, name: "默认", color: "#3b82f6" },
    { id: 2, name: "工作", color: "#f59e0b" },
    { id: 3, name: "学习", color: "#22c55e" },
  ];
}

function seedTodos(): Todo[] {
  return [
    { id: 1, title: "学习 Tauri 框架", status: "in_progress", groupId: 3, note: "", steps: [{ id: 1, text: "阅读官方文档", completed: true }, { id: 2, text: "动手实践示例项目", completed: false }], createdAt: "2026-09-15T09:00:00.000Z" },
    { id: 2, title: "搭建项目脚手架", status: "completed", groupId: 2, note: "", steps: [{ id: 3, text: "", completed: false }], createdAt: "2026-09-16T10:30:00.000Z" },
    { id: 3, title: "实现 Todo 功能", status: "in_progress", groupId: 2, note: "", steps: [{ id: 4, text: "", completed: false }], createdAt: "2026-09-17T14:00:00.000Z" },
    { id: 4, title: "添加数据持久化", status: "not_started", groupId: 2, note: "", steps: [{ id: 5, text: "", completed: false }], createdAt: "2026-09-18T08:45:00.000Z" },
    { id: 5, title: "整理笔记", status: "not_started", groupId: 3, note: "", steps: [{ id: 6, text: "", completed: false }], createdAt: "2026-09-19T16:20:00.000Z" },
  ];
}

const saveData = createDebouncedSaver<PersistedData>(KEYS.data, {
  // 先落盘再发通知，其它窗口收到后读到的才是新值
  onFlushed: () => notify(TODO_CHANGED),
});

/** 取一组对象中数值字段的最大值，用于校正自增 ID */
function maxOf<T>(list: readonly T[], pick: (item: T) => number): number {
  return list.reduce((max, item) => Math.max(max, pick(item) || 0), 0);
}

export const useTodoStore = defineStore("todo", () => {
  // ===== 数据 =====
  const groups = ref<TodoGroup[]>(seedGroups());
  const todos = ref<Todo[]>(seedTodos());
  const nextGroupId = ref(4);
  const nextTodoId = ref(6);
  const nextStepId = ref(7);
  /** 持久化数据是否已加载完成 */
  const ready = ref(false);

  // ===== 选中态 =====
  const selectedGroupId = ref(1);
  const selectedTodoId = ref<number | null>(null);

  // ===== 派生数据 =====
  const selectedGroup = computed(() => groups.value.find((g) => g.id === selectedGroupId.value) ?? null);
  const selectedTodo = computed(() => todos.value.find((t) => t.id === selectedTodoId.value) ?? null);
  /** 当前群组下的任务，顺序即展示顺序（拖拽排序的作用范围） */
  const currentGroupTodos = computed(() => todos.value.filter((t) => t.groupId === selectedGroupId.value));
  /** 各群组的任务数，一次遍历供左栏列表复用 */
  const groupCounts = computed(() => {
    const counts: Record<number, number> = {};
    for (const todo of todos.value) counts[todo.groupId] = (counts[todo.groupId] ?? 0) + 1;
    return counts;
  });
  const statusCounts = computed(() => {
    const base = currentGroupTodos.value;
    return {
      all: base.length,
      not_started: base.filter((t) => t.status === "not_started").length,
      in_progress: base.filter((t) => t.status === "in_progress").length,
      completed: base.filter((t) => t.status === "completed").length,
    };
  });
  const stepProgress = computed(() => {
    const steps = selectedTodo.value?.steps ?? [];
    return { done: steps.filter((s) => s.completed).length, total: steps.length };
  });

  // ===== 选择 =====
  function selectGroup(id: number) {
    selectedGroupId.value = id;
    selectedTodoId.value = null;
  }

  function selectTodo(id: number) {
    selectedTodoId.value = id;
  }

  // ===== 群组增删改 =====
  function addGroup(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const color = GROUP_COLORS[groups.value.length % GROUP_COLORS.length];
    groups.value.push({ id: nextGroupId.value++, name: trimmed, color });
  }

  function renameGroup(id: number, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const group = groups.value.find((g) => g.id === id);
    if (group) group.name = trimmed;
  }

  function deleteGroup(id: number) {
    if (groups.value.length <= 1) return;
    groups.value = groups.value.filter((g) => g.id !== id);
    todos.value = todos.value.filter((t) => t.groupId !== id);
    if (selectedGroupId.value === id) {
      selectedGroupId.value = groups.value[0]?.id ?? 1;
      selectedTodoId.value = null;
    }
  }

  /**
   * 群组排序：from 为当前下标，to 为"移除拖拽项后数组"的插入下标
   */
  function moveGroup(from: number, to: number) {
    const [group] = groups.value.splice(from, 1);
    if (group) groups.value.splice(to, 0, group);
  }

  // ===== 任务增删改 =====
  function addTodo(title: string) {
    const trimmed = title.trim();
    if (!trimmed) return;
    todos.value.push({
      id: nextTodoId.value++,
      title: trimmed,
      status: "not_started",
      groupId: selectedGroupId.value,
      note: "",
      steps: [newStep()],
      createdAt: new Date().toISOString(),
    });
  }

  function toggleTodo(todo: Todo) {
    todo.status = todo.status === "completed" ? "not_started" : "completed";
  }

  function removeTodo(id: number) {
    todos.value = todos.value.filter((t) => t.id !== id);
    if (selectedTodoId.value === id) selectedTodoId.value = null;
  }

  /**
   * 任务排序：from / to 是"当前群组可见列表"中的下标，
   * to 为移除拖拽项后数组的插入下标（与 moveGroup / moveStep 语义一致），
   * 需映射回全局 todos（本组任务在数组中不一定连续）。
   */
  function moveTodo(from: number, to: number) {
    const visible = currentGroupTodos.value;
    const dragged = visible[from];
    if (!dragged) return;
    // 移除拖拽项后，处于插入点右侧的那一项即为锚点
    const successor = visible.filter((_, i) => i !== from)[to];
    todos.value.splice(todos.value.indexOf(dragged), 1);

    let insertAt = todos.value.length;
    if (successor) {
      insertAt = todos.value.indexOf(successor);
    } else {
      // 插到本组最后
      todos.value.forEach((t, i) => {
        if (t.groupId === dragged.groupId) insertAt = i + 1;
      });
    }
    todos.value.splice(insertAt, 0, dragged);
  }

  // ===== 步骤增删改 =====
  function newStep(): Step {
    return { id: nextStepId.value++, text: "", completed: false };
  }

  function addStep(todo: Todo) {
    todo.steps.push(newStep());
  }

  function removeStep(todo: Todo, stepId: number) {
    if (todo.steps.length <= 1) return;
    todo.steps = todo.steps.filter((s) => s.id !== stepId);
  }

  function toggleStep(step: Step) {
    step.completed = !step.completed;
  }

  function moveStep(todo: Todo, from: number, to: number) {
    const [step] = todo.steps.splice(from, 1);
    if (step) todo.steps.splice(to, 0, step);
  }

  // ===== 跨窗口同步与自动保存 =====
  /** 最近一次已同步内容的指纹，用于识别“从盘重载”引发的 watcher 触发 */
  let syncedJson = "";

  /** 剥离响应式代理，得到可直接落盘与走 IPC 的纯数据 */
  function snapshot(): PersistedData {
    return {
      groups: toRaw(groups.value),
      todos: toRaw(todos.value),
      nextGroupId: nextGroupId.value,
      nextTodoId: nextTodoId.value,
      nextStepId: nextStepId.value,
    };
  }

  /** 选中的群组 / 任务可能在其它窗口被删除，重载后需自校正（选中态本身不跳窗口同步） */
  function ensureSelection() {
    if (!groups.value.some((g) => g.id === selectedGroupId.value)) {
      selectedGroupId.value = groups.value[0]?.id ?? 1;
      selectedTodoId.value = null;
    }
    if (selectedTodoId.value !== null && !todos.value.some((t) => t.id === selectedTodoId.value)) {
      selectedTodoId.value = null;
    }
  }

  /** 把盘上的数据当作当前状态；syncedJson 同步为同一指纹， watcher 因此不会再把这份数据写回去 */
  function adopt(stored: AppData | undefined) {
    if (!stored) return;
    groups.value = stored.groups ?? [];
    todos.value = stored.todos ?? [];

    const stepIds = todos.value.flatMap((t) => t.steps ?? []);
    // 自增 ID 必须大于现存最大 ID，否则新增项会撞 key；且只单调递增，拿旧数据时不会重复发号
    nextGroupId.value = Math.max(nextGroupId.value, stored.nextGroupId ?? 0, maxOf(groups.value, (g) => g.id) + 1);
    nextTodoId.value = Math.max(nextTodoId.value, stored.nextTodoId ?? 0, maxOf(todos.value, (t) => t.id) + 1);
    nextStepId.value = Math.max(nextStepId.value, stored.nextStepId ?? 0, maxOf(stepIds, (s) => s.id) + 1);

    // 向后兼容：旧数据缺 steps / createdAt 时补全
    todos.value.forEach((todo) => {
      if (!Array.isArray(todo.steps) || todo.steps.length === 0) todo.steps = [newStep()];
      if (!todo.createdAt) todo.createdAt = new Date().toISOString();
    });

    ensureSelection();
    syncedJson = JSON.stringify(snapshot());
  }

  /**
   * 其它窗口已落盘：丢弃本地未写入的防抖队列并以文件为准。
   * 代价是本地恰好在同时未保存的那次编辑会被覆盖——两个窗口并发编辑同一条数据时必然丢一头，
   * 靠单一仲裁者收敛比各持一份快照互相盖回去可靠。
   */
  async function reload() {
    saveData.cancel();
    adopt(await readKey<AppData>(KEYS.data));
  }

  async function init() {
    const stored = await readKey<AppData>(KEYS.data);
    adopt(stored);
    // 首次运行：马上把内存里的示例数据落成盘上基线。
    // 否则每个新窗口各自持一份内存 seed，一旦 seed 里掺入时间戳/随机值就会分叉
    if (!stored) saveData(snapshot());
    ready.value = true;

    // 以上赋值发生在 watcher 注册之前，因此加载本身不会触发多余的写入
    watch(
      [groups, todos],
      () => {
        const data = snapshot();
        const json = JSON.stringify(data);
        if (json === syncedJson) return;
        syncedJson = json;
        saveData(data);
      },
      { deep: true },
    );

    await onNotify(TODO_CHANGED, () => void reload());
  }

  return {
    groups,
    todos,
    ready,
    selectedGroupId,
    selectedTodoId,
    selectedGroup,
    selectedTodo,
    currentGroupTodos,
    groupCounts,
    statusCounts,
    stepProgress,
    selectGroup,
    selectTodo,
    addGroup,
    renameGroup,
    deleteGroup,
    moveGroup,
    addTodo,
    toggleTodo,
    removeTodo,
    moveTodo,
    addStep,
    removeStep,
    toggleStep,
    moveStep,
    init,
  };
});
