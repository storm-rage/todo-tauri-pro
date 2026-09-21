import { ref, computed, watch, onMounted } from "vue";
import { load } from "@tauri-apps/plugin-store";
import type { AppData, Todo, TodoGroup, TodoStatus, Theme } from "../types";

/** 群组配色循环表 */
export const groupColors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

/** 首次运行时的默认数据 */
export const defaultData: AppData = {
  groups: [
    { id: 1, name: "默认", color: "#3b82f6" },
    { id: 2, name: "工作", color: "#f59e0b" },
    { id: 3, name: "学习", color: "#22c55e" },
  ],
  todos: [
    { id: 1, title: "学习 Tauri 框架", status: "in_progress", groupId: 3, note: "", steps: [{ id: 1, text: "阅读官方文档", completed: true }, { id: 2, text: "动手实践示例项目", completed: false }], createdAt: "2026-09-15T09:00:00.000Z" },
    { id: 2, title: "搭建项目脚手架", status: "completed", groupId: 2, note: "", steps: [{ id: 3, text: "", completed: false }], createdAt: "2026-09-16T10:30:00.000Z" },
    { id: 3, title: "实现 Todo 功能", status: "in_progress", groupId: 2, note: "", steps: [{ id: 4, text: "", completed: false }], createdAt: "2026-09-17T14:00:00.000Z" },
    { id: 4, title: "添加数据持久化", status: "not_started", groupId: 2, note: "", steps: [{ id: 5, text: "", completed: false }], createdAt: "2026-09-18T08:45:00.000Z" },
    { id: 5, title: "整理笔记", status: "not_started", groupId: 3, note: "", steps: [{ id: 6, text: "", completed: false }], createdAt: "2026-09-19T16:20:00.000Z" },
  ],
  nextGroupId: 4,
  nextTodoId: 6,
  nextStepId: 7,
  theme: "light",
};

let store: Awaited<ReturnType<typeof load>> | null = null;

// ===== 响应式状态 =====
export const groups = ref<TodoGroup[]>(defaultData.groups);
export const todos = ref<Todo[]>(defaultData.todos);
export const theme = ref<Theme>(defaultData.theme);

// 自增 ID 计数器（非响应式，仅内部使用）
export const ids = {
  group: defaultData.nextGroupId,
  todo: defaultData.nextTodoId,
  step: defaultData.nextStepId,
};

// ===== 派生状态 =====
export const currentGroupTodos = computed(() =>
  todos.value.filter((t) => t.groupId === selectedGroupId.value)
);

// 选中态（供 actions 与视图共享）
export const selectedGroupId = ref(1);
export const selectedTodoId = ref<number | null>(null);

export const selectedGroup = computed(() => groups.value.find((g) => g.id === selectedGroupId.value) ?? null);
export const selectedTodo = computed(() => todos.value.find((t) => t.id === selectedTodoId.value) ?? null);

// ===== 主题 =====
export function applyTheme() {
  document.documentElement.classList.toggle("dark", theme.value === "dark");
}

export async function saveTheme() {
  if (!store) return;
  await store.set("theme", theme.value);
  await store.save();
}

export function toggleTheme() {
  theme.value = theme.value === "light" ? "dark" : "light";
  applyTheme();
  saveTheme();
}

// ===== 数据持久化 =====
export async function saveData() {
  if (!store) return;
  await store.set("appData", {
    groups: groups.value,
    todos: todos.value,
    nextGroupId: ids.group,
    nextTodoId: ids.todo,
    nextStepId: ids.step,
  } satisfies Omit<AppData, "theme">);
  await store.save();
}

/** 加载持久化数据，需在组件 setup 中调用 */
export async function initStore() {
  try {
    store = await load("todo-data.json", { autoSave: false });
    const data = await store.get<AppData>("appData");
    if (data) {
      groups.value = data.groups;
      todos.value = data.todos;
      ids.group = data.nextGroupId;
      ids.todo = data.nextTodoId;
      ids.step = data.nextStepId ?? 1;
      // 向后兼容：为没有 steps / createdAt 的旧数据补全字段
      todos.value.forEach((todo) => {
        if (!todo.steps) {
          todo.steps = [{ id: ids.step++, text: "", completed: false }];
        }
        if (!todo.createdAt) {
          todo.createdAt = new Date().toISOString();
        }
      });
      if (groups.value.length > 0) {
        selectedGroupId.value = groups.value[0].id;
      }
    }
    const savedTheme = await store.get<Theme>("theme");
    if (savedTheme) {
      theme.value = savedTheme;
    }
  } catch (e) {
    console.warn("Failed to load stored data, using defaults:", e);
  }
  applyTheme();

  // 数据变化时自动保存
  watch([groups, todos], () => { saveData(); }, { deep: true });
}

/** 挂载时初始化，封装 onMounted 以便组件只需调用一次 */
export function useAppState() {
  onMounted(initStore);
  return {
    groups,
    todos,
    theme,
    selectedGroupId,
    selectedTodoId,
    selectedGroup,
    selectedTodo,
    currentGroupTodos,
    toggleTheme,
  };
}

// 供 actions 内部按状态切换使用
export type { TodoStatus };
