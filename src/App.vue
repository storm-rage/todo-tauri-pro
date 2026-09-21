<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from "vue";
import { load } from "@tauri-apps/plugin-store";
import { getCurrentWindow } from "@tauri-apps/api/window";

type TodoStatus = "not_started" | "in_progress" | "completed";

interface TodoGroup {
  id: number;
  name: string;
  color: string;
}

interface Step {
  id: number;
  text: string;
  completed: boolean;
}

interface Todo {
  id: number;
  title: string;
  status: TodoStatus;
  groupId: number;
  note: string;
  steps: Step[];
  createdAt: string;
}

interface AppData {
  groups: TodoGroup[];
  todos: Todo[];
  nextGroupId: number;
  nextTodoId: number;
  nextStepId: number;
  theme: 'light' | 'dark';
}

const groupColors = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

const defaultData: AppData = {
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
  theme: 'light' as const,
};

let store: Awaited<ReturnType<typeof load>> | null = null;

const groups = ref<TodoGroup[]>(defaultData.groups);
const todos = ref<Todo[]>(defaultData.todos);
let nextGroupId = defaultData.nextGroupId;
let nextTodoId = defaultData.nextTodoId;
let nextStepId = defaultData.nextStepId;

const theme = ref<'light' | 'dark'>(defaultData.theme);

function applyTheme() {
  document.documentElement.classList.toggle('dark', theme.value === 'dark');
}

function toggleTheme() {
  theme.value = theme.value === 'light' ? 'dark' : 'light';
  applyTheme();
  saveTheme();
}

async function saveTheme() {
  if (!store) return;
  await store.set('theme', theme.value);
  await store.save();
}

// ===== 窗口控制 =====
const win = getCurrentWindow();
const isMaximized = ref(false);

async function updateMaximized() {
  isMaximized.value = await win.isMaximized();
}

function minimizeWin() { win.minimize(); }
function toggleMaximizeWin() { win.toggleMaximize(); updateMaximized(); }
function closeWin() { win.close(); }

const selectedGroupId = ref(1);
const selectedTodoId = ref<number | null>(null);
const newTitle = ref("");
const newGroupName = ref("");
const editingGroupId = ref<number | null>(null);
const editingGroupName = ref("");

const selectedGroup = computed(() => groups.value.find((g) => g.id === selectedGroupId.value) ?? null);
const selectedTodo = computed(() => todos.value.find((t) => t.id === selectedTodoId.value) ?? null);

const currentGroupTodos = computed(() =>
  todos.value.filter((t) => t.groupId === selectedGroupId.value)
);

const statusLabel: Record<TodoStatus, string> = {
  not_started: "未开始",
  in_progress: "进行中",
  completed: "已完成",
};

const statusColor: Record<TodoStatus, string> = {
  not_started: "#999",
  in_progress: "#3b82f6",
  completed: "#22c55e",
};

function formatDate(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDateTime(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${formatDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ===== 数据持久化 =====
async function saveData() {
  if (!store) return;
  await store.set("appData", {
    groups: groups.value,
    todos: todos.value,
    nextGroupId,
    nextTodoId,
    nextStepId,
  } satisfies Omit<AppData, 'theme'>);
  await store.save();
}

onMounted(async () => {
  try {
    store = await load("todo-data.json", { autoSave: false });
    const data = await store.get<AppData>("appData");
    if (data) {
      groups.value = data.groups;
      todos.value = data.todos;
      nextGroupId = data.nextGroupId;
      nextTodoId = data.nextTodoId;
      nextStepId = data.nextStepId ?? 1;
      // 向后兼容：为没有 steps 的旧数据初始化默认步骤
      todos.value.forEach(todo => {
        if (!todo.steps) {
          todo.steps = [{ id: nextStepId++, text: "", completed: false }];
        }
        if (!todo.createdAt) {
          todo.createdAt = new Date().toISOString();
        }
      });
      if (groups.value.length > 0) {
        selectedGroupId.value = groups.value[0].id;
      }
    }
    const savedTheme = await store.get<'light' | 'dark'>('theme');
    if (savedTheme) {
      theme.value = savedTheme;
    }
  } catch (e) {
    console.warn("Failed to load stored data, using defaults:", e);
  }
  applyTheme();
});

watch([groups, todos], () => { saveData(); }, { deep: true });

function groupCount(groupId: number) {
  return todos.value.filter((t) => t.groupId === groupId).length;
}

function selectGroup(id: number) {
  selectedGroupId.value = id;
  selectedTodoId.value = null;
}

function selectTodo(id: number) {
  selectedTodoId.value = id;
}

function addGroup() {
  const name = newGroupName.value.trim();
  if (!name) return;
  const color = groupColors[groups.value.length % groupColors.length];
  groups.value.push({ id: nextGroupId++, name, color });
  newGroupName.value = "";
}

function startEditGroup(group: TodoGroup) {
  editingGroupId.value = group.id;
  editingGroupName.value = group.name;
}

function saveEditGroup() {
  const name = editingGroupName.value.trim();
  if (!name || editingGroupId.value === null) return;
  const g = groups.value.find((g) => g.id === editingGroupId.value);
  if (g) g.name = name;
  editingGroupId.value = null;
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

// ===== 拖拽排序 =====
const dragGroupIndex = ref<number | null>(null);
const dragTodoIndex = ref<number | null>(null);
const hoverTodoIndex = ref<number | null>(null); // 在当前可见任务列表中的索引

// ===== 群组栏宽度拖拽 =====
const groupColWidth = ref(180);

function startResize(e: MouseEvent) {
  e.preventDefault();
  const startX = e.clientX;
  const startWidth = groupColWidth.value;
  function onMove(ev: MouseEvent) {
    groupColWidth.value = Math.max(140, Math.min(320, startWidth + ev.clientX - startX));
  }
  function onUp() {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
  }
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

function onGroupDragStart(e: DragEvent, index: number) {
  dragGroupIndex.value = index;
  e.dataTransfer!.effectAllowed = 'move';
  e.dataTransfer!.setData('text/plain', String(index));
}

function onGroupDragOver(e: DragEvent) {
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'move';
}

function onGroupDragEnter(e: DragEvent, index: number) {
  e.preventDefault();
  if (dragGroupIndex.value === null || dragGroupIndex.value === index) return;
  const dragged = groups.value[dragGroupIndex.value];
  groups.value.splice(dragGroupIndex.value, 1);
  groups.value.splice(index, 0, dragged);
  dragGroupIndex.value = index;
}

function onGroupDrop(e: DragEvent) {
  e.preventDefault();
  dragGroupIndex.value = null;
}

function onGroupDragEnd() {
  dragGroupIndex.value = null;
}

function onTodoDragStart(e: DragEvent, index: number) {
  dragTodoIndex.value = index;
  hoverTodoIndex.value = index;
  e.dataTransfer!.effectAllowed = 'move';
  e.dataTransfer!.setData('text/plain', String(index));
}

function onTodoDragOver(e: DragEvent) {
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'move';
}

function onTodoDragEnter(e: DragEvent, index: number) {
  e.preventDefault();
  // 拖动过程中只记录悬停位置做视觉提示，释放时才换位，避免持续重排抖动
  hoverTodoIndex.value = index;
}

function onTodoDrop(e: DragEvent, todo: Todo) {
  e.preventDefault();
  e.stopPropagation();
  const from = dragTodoIndex.value;
  const hover = hoverTodoIndex.value;
  if (from === null || hover === null) return;
  const visible = currentGroupTodos.value;
  // 把可见列表索引换算成全局 todos 数组中的真实索引
  const fromGlobal = todos.value.findIndex((t) => t.id === visible[from].id);
  let toGlobal = todos.value.findIndex((t) => t.id === visible[hover].id);
  // 鼠标在目标项下半部分则插到其后
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  if (e.clientY > rect.top + rect.height / 2 && toGlobal < todos.value.length - 1) toGlobal += 1;
  // 动画期间保持拖拽视觉状态，被拖项跟着滑动，结束后再清除
  flipMoveList(document.querySelector('.todo-list'), () => {
    const [dragged] = todos.value.splice(fromGlobal, 1);
    todos.value.splice(toGlobal, 0, dragged);
  }, () => {
    dragTodoIndex.value = null;
    hoverTodoIndex.value = null;
  });
}

function onTodoListDrop(e: DragEvent) {
  // 在列表空白处释放：移到当前分组末尾
  e.preventDefault();
  const from = dragTodoIndex.value;
  if (from === null || hoverTodoIndex.value === null) return;
  const visible = currentGroupTodos.value;
  const draggedTodo = visible[from];
  const fromGlobal = todos.value.findIndex((t) => t.id === draggedTodo.id);
  // 当前分组最后一个任务的全局索引，夹到合法插入区间 [fromGlobal, length-1]
  let lastInGroup = fromGlobal;
  todos.value.forEach((t, i) => { if (t.groupId === draggedTodo.groupId) lastInGroup = i; });
  const toGlobal = Math.min(Math.max(lastInGroup, fromGlobal), todos.value.length - 1);
  flipMoveList(document.querySelector('.todo-list'), () => {
    const [dragged] = todos.value.splice(fromGlobal, 1);
    todos.value.splice(toGlobal, 0, dragged);
  }, () => {
    dragTodoIndex.value = null;
    hoverTodoIndex.value = null;
  });
}

function onTodoDragEnd() {
  dragTodoIndex.value = null;
  hoverTodoIndex.value = null;
}

// ===== 步骤拖拽排序 =====
const dragStepIndex = ref<number | null>(null);
const hoverStepIndex = ref<number | null>(null);

/** FLIP 动画：先换位，再让列表内各元素从旧位置平滑移动到新位置；done 在全部动画结束后回调 */
function flipMoveList(list: HTMLElement | null, mutate: () => void, done?: () => void) {
  if (!list) { mutate(); done?.(); return; }
  const items = '[data-step-id], [data-todo-id]';
  const els = Array.from(list.querySelectorAll<HTMLElement>(items));
  // First：记录换位前各元素位置
  const firstRects = new Map(els.map((el) => [el, el.getBoundingClientRect()]));
  mutate();
  nextTick(() => {
    const newEls = Array.from(list.querySelectorAll<HTMLElement>(items));
    let pending = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      done?.();
    };
    newEls.forEach((el) => {
      const first = firstRects.get(el);
      if (!first) return;
      const last = el.getBoundingClientRect();
      const dy = first.top - last.top;
      if (Math.abs(dy) < 1) return;
      // 清掉上一轮可能残留的内联样式，避免测量偏移
      el.style.transition = '';
      el.style.transform = '';
      // Invert：先反向位移回旧位置
      el.style.transform = `translateY(${dy}px)`;
      void el.offsetWidth; // 强制重排，提交起始状态
      // Play：滑动到新位置
      el.style.transition = 'transform 0.24s cubic-bezier(0.2, 0.6, 0.35, 1)';
      el.style.transform = '';
      pending++;
      const clean = (ev: TransitionEvent) => {
        if (ev.propertyName !== 'transform') return;
        el.style.transition = '';
        el.removeEventListener('transitionend', clean);
        if (--pending === 0) finish();
      };
      el.addEventListener('transitionend', clean);
    });
    // 防抖兑底：极端情况下 transitionend 丢失也能恢复状态
    if (pending > 0) setTimeout(finish, 350);
    else finish();
  });
}

function onStepDragStart(e: DragEvent, index: number) {
  dragStepIndex.value = index;
  hoverStepIndex.value = index;
  e.dataTransfer!.effectAllowed = 'move';
  e.dataTransfer!.setData('text/plain', String(index));
}

function onStepDragOver(e: DragEvent) {
  e.preventDefault();
  e.dataTransfer!.dropEffect = 'move';
}

function onStepDragEnter(e: DragEvent, index: number) {
  e.preventDefault();
  // 拖动过程中只记录悬停位置做视觉提示，不实时换位，避免长距离拖动时持续重排抖动
  hoverStepIndex.value = index;
}

function moveStepTo(todo: Todo, from: number, to: number) {
  if (from === to) return;
  flipMoveList(document.querySelector('.steps-list'), () => {
    const [dragged] = todo.steps.splice(from, 1);
    todo.steps.splice(to, 0, dragged);
  });
}

function onStepDrop(e: DragEvent, todo: Todo) {
  e.preventDefault();
  if (dragStepIndex.value === null) return;
  // 根据释放位置计算插入索引：排除已移出的拖拽项后，鼠标在目标项下半部分则插到其后
  let to = hoverStepIndex.value ?? dragStepIndex.value;
  const target = e.currentTarget as HTMLElement;
  const rect = target.getBoundingClientRect();
  if (e.clientY > rect.top + rect.height / 2 && to < todo.steps.length - 1) to += 1;
  moveStepTo(todo, dragStepIndex.value, to);
  dragStepIndex.value = null;
  hoverStepIndex.value = null;
}

function onStepListDrop(e: DragEvent, todo: Todo) {
  // 在列表空白处释放：移到末尾
  e.preventDefault();
  if (dragStepIndex.value === null) return;
  moveStepTo(todo, dragStepIndex.value, todo.steps.length - 1);
  dragStepIndex.value = null;
  hoverStepIndex.value = null;
}

function onStepDragEnd() {
  dragStepIndex.value = null;
  hoverStepIndex.value = null;
}

function addTodo() {
  const title = newTitle.value.trim();
  if (!title) return;
  todos.value.push({ id: nextTodoId++, title, status: "not_started", groupId: selectedGroupId.value, note: "", steps: [{ id: nextStepId++, text: "", completed: false }], createdAt: new Date().toISOString() });
  newTitle.value = "";
}

function toggleTodo(todo: Todo) {
  todo.status = todo.status === "completed" ? "not_started" : "completed";
}

function removeTodo(id: number) {
  todos.value = todos.value.filter((t) => t.id !== id);
  if (selectedTodoId.value === id) selectedTodoId.value = null;
}

// ===== 步骤管理 =====
function addStep(todo: Todo) {
  todo.steps.push({ id: nextStepId++, text: "", completed: false });
}

function removeStep(todo: Todo, stepId: number) {
  if (todo.steps.length <= 1) return;
  todo.steps = todo.steps.filter((s) => s.id !== stepId);
}

function toggleStep(step: Step) {
  step.completed = !step.completed;
}

const stepProgress = computed(() => {
  if (!selectedTodo.value) return { done: 0, total: 0 };
  const total = selectedTodo.value.steps.length;
  const done = selectedTodo.value.steps.filter((s) => s.completed).length;
  return { done, total };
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
</script>

<template>
  <!-- ===== 自定义标题栏 ===== -->
  <div class="titlebar" data-tauri-drag-region style="display:flex!important;flex-wrap:nowrap!important;align-items:center;justify-content:space-between;height:36px;min-height:36px;width:100%;flex-shrink:0;padding:0 4px 0 12px;user-select:none;">
    <div data-tauri-drag-region style="display:flex;align-items:center;flex:1;min-width:0;overflow:hidden;">
      <span class="titlebar-title">📋 Todo 任务管理</span>
    </div>
    <div style="display:flex!important;flex-wrap:nowrap!important;align-items:center;flex-shrink:0;">
      <button style="border:none!important;outline:none!important;background:transparent!important;appearance:none!important;-webkit-appearance:none!important;width:46px;height:36px;color:#555;font-size:0.85em;cursor:pointer;display:flex;align-items:center;justify-content:center;" @click="toggleTheme" :title="theme === 'light' ? '切换暗色模式' : '切换浅色模式'">
        {{ theme === 'light' ? '🌙' : '☀️' }}
      </button>
      <span style="color:#ccc;font-size:0.75em;margin:0 20px;user-select:none;">|</span>
      <button style="border:none!important;outline:none!important;background:transparent!important;appearance:none!important;-webkit-appearance:none!important;width:46px;height:36px;color:#555;font-size:0.85em;cursor:pointer;display:flex;align-items:center;justify-content:center;" @click="minimizeWin" title="最小化">─</button>
      <button style="border:none!important;outline:none!important;background:transparent!important;appearance:none!important;-webkit-appearance:none!important;width:46px;height:36px;color:#555;font-size:0.85em;cursor:pointer;display:flex;align-items:center;justify-content:center;" @click="toggleMaximizeWin" title="最大化">
        {{ isMaximized ? '❐' : '□' }}
      </button>
      <button style="border:none!important;outline:none!important;background:transparent!important;appearance:none!important;-webkit-appearance:none!important;width:46px;height:36px;color:#555;font-size:0.85em;cursor:pointer;display:flex;align-items:center;justify-content:center;" @click="closeWin" title="关闭">✕</button>
    </div>
  </div>

  <div class="layout">
    <!-- ===== 左栏：群组列表 ===== -->
    <aside class="col-groups" :style="{ width: groupColWidth + 'px' }">
      <form class="group-add-form" @submit.prevent="addGroup">
        <input v-model="newGroupName" placeholder="新群组名称..." class="group-input" />
        <button type="submit" class="group-add-btn">＋</button>
      </form>

      <ul class="group-list">
        <li
          v-for="(group, index) in groups"
          :key="group.id"
          :class="['group-item', { active: selectedGroupId === group.id, dragging: dragGroupIndex === index }]"
          draggable="true"
          @click="selectGroup(group.id)"
          @dragstart="onGroupDragStart($event, index)"
          @dragover="onGroupDragOver($event)"
          @dragenter="onGroupDragEnter($event, index)"
          @drop="onGroupDrop($event)"
          @dragend="onGroupDragEnd"
        >
          <span class="group-dot" :style="{ background: group.color }"></span>

          <template v-if="editingGroupId === group.id">
            <input
              v-model="editingGroupName"
              class="group-edit-input"
              @keyup.enter="saveEditGroup"
              @blur="saveEditGroup"
              @click.stop
              autofocus
            />
          </template>
          <template v-else>
            <span class="group-name">{{ group.name }}</span>
          </template>

          <span class="group-count">{{ groupCount(group.id) }}</span>

          <div class="group-actions">
            <button class="act-btn" @click.stop="startEditGroup(group)" title="重命名">✎</button>
            <button v-if="groups.length > 1" class="act-btn del" @click.stop="deleteGroup(group.id)" title="删除">✕</button>
          </div>
        </li>
      </ul>
    </aside>

    <div class="col-resizer" @mousedown="startResize"></div>

    <!-- ===== 中栏：任务列表 ===== -->
    <section class="col-tasks">
      <header class="col-tasks-header">
        <h1>
          <span class="header-dot" :style="{ background: selectedGroup?.color }"></span>
          {{ selectedGroup?.name }}
        </h1>
        <span class="task-total">{{ statusCounts.all }} 项</span>
      </header>

      <form class="add-form" @submit.prevent="addTodo">
        <input v-model="newTitle" placeholder="输入新任务..." class="add-input" />
        <button type="submit" class="add-btn">＋</button>
      </form>

      <ul class="todo-list" @dragover.prevent @drop="onTodoListDrop($event)">
        <li
          v-for="(todo, index) in currentGroupTodos"
          :key="todo.id"
          :data-todo-id="todo.id"
          :class="['todo-item', { active: selectedTodoId === todo.id, done: todo.status === 'completed', dragging: dragTodoIndex === index, 'drop-target': hoverTodoIndex === index && dragTodoIndex !== null && dragTodoIndex !== index }]"
          draggable="true"
          @click="selectTodo(todo.id)"
          @dragstart="onTodoDragStart($event, index)"
          @dragover="onTodoDragOver($event)"
          @dragenter="onTodoDragEnter($event, index)"
          @drop="onTodoDrop($event, todo)"
          @dragend="onTodoDragEnd"
        >
          <label class="todo-check" @click.stop>
            <input
              type="checkbox"
              :checked="todo.status === 'completed'"
              @change="toggleTodo(todo)"
            />
            <span class="checkmark"></span>
          </label>

          <div class="todo-info">
            <span :class="['todo-title', { crossed: todo.status === 'completed' }]">{{ todo.title }}</span>
            <div class="todo-meta">
              <span class="todo-status-tag" :style="{ color: statusColor[todo.status], background: statusColor[todo.status] + '18' }">
                {{ statusLabel[todo.status] }}
              </span>
              <span v-if="todo.createdAt" class="todo-date">{{ formatDate(todo.createdAt) }}</span>
            </div>
          </div>

          <button class="delete-btn" @click.stop="removeTodo(todo.id)">✕</button>
        </li>
        <li v-if="currentGroupTodos.length === 0" class="empty-tip">暂无任务</li>
      </ul>

      <footer class="col-footer">
        已完成 {{ statusCounts.completed }} / {{ statusCounts.all }}
      </footer>
    </section>

    <!-- ===== 右栏：任务详情 ===== -->
    <section class="col-detail">
      <template v-if="selectedTodo">
        <!-- <div class="detail-top">
          <span class="detail-group-badge" :style="{ background: selectedGroup?.color + '22', color: selectedGroup?.color }">
            <span class="badge-dot" :style="{ background: selectedGroup?.color }"></span>
            {{ selectedGroup?.name }}
          </span>
        </div> -->

        <div class="detail-card">
          <div class="detail-title-row">
            <label class="todo-check big">
              <input
                type="checkbox"
                :checked="selectedTodo.status === 'completed'"
                @change="toggleTodo(selectedTodo)"
              />
              <span class="checkmark"></span>
            </label>
            <input
              class="detail-title-input"
              :class="{ crossed: selectedTodo.status === 'completed' }"
              :value="selectedTodo.title"
              @input="selectedTodo.title = ($event.target as HTMLInputElement).value"
              placeholder="输入任务标题..."
            />
          </div>

          <div class="detail-fields">
            <div class="field full steps-field">
              <div class="steps-header">
                <div class="step-count">
                  <label>步骤</label>
                  <span class="step-progress">{{ stepProgress.done }}/{{ stepProgress.total }}</span>
                  <button class="step-add-btn" @click="addStep(selectedTodo)">＋ 添加步骤</button>
                </div>
                
                <!-- <span v-if="selectedTodo.createdAt" class="created-at-value">🕒 {{ formatDateTime(selectedTodo.createdAt) }}</span> -->
                <select
                  class="status-select"
                  :value="selectedTodo.status"
                  @change="selectedTodo.status = ($event.target as HTMLSelectElement).value as TodoStatus"
                  :style="{ color: statusColor[selectedTodo.status] }"
                >
                  <option v-for="s in (['not_started', 'in_progress', 'completed'] as const)" :key="s" :value="s">
                    {{ statusLabel[s] }}
                  </option>
                </select>
              </div>
              <div class="steps-list" @dragover.prevent @drop="onStepListDrop($event, selectedTodo)">
                <div
                  v-for="(step, index) in selectedTodo.steps"
                  :key="step.id"
                  :data-step-id="step.id"
                  :class="['step-item', { dragging: dragStepIndex === index, 'drop-target': hoverStepIndex === index && dragStepIndex !== null && dragStepIndex !== index }]"
                  draggable="true"
                  @dragstart="onStepDragStart($event, index)"
                  @dragover="onStepDragOver($event)"
                  @dragenter="onStepDragEnter($event, index)"
                  @drop="onStepDrop($event, selectedTodo)"
                  @dragend="onStepDragEnd"
                >
                  <label class="todo-check" @click.stop>
                    <input type="checkbox" :checked="step.completed" @change="toggleStep(step)" />
                    <span class="checkmark"></span>
                  </label>
                  <input
                    v-model="step.text"
                    class="step-input"
                    :class="{ crossed: step.completed }"
                    placeholder="输入步骤内容..."
                  />
                  <button v-if="selectedTodo.steps.length > 1" class="step-del-btn" @click.stop="removeStep(selectedTodo, step.id)" title="删除步骤">✕</button>
                </div>
              </div>
            </div>

            <div class="field full">
              <label>备注</label>
              <textarea v-model="selectedTodo.note" class="note-area" placeholder="添加备注..." rows="3"></textarea>
            </div>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="no-detail">
          <div class="no-detail-icon">📋</div>
          <p>选择一个任务查看详情</p>
        </div>
      </template>
    </section>
  </div>
</template>

<style>
html, body {
  margin: 0;
  padding: 0;
  overflow: hidden !important;
  width: 100%;
  height: 100%;
}
#app {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden !important;
}
* { box-sizing: border-box; }
*::before, *::after { box-sizing: border-box; }
button, input, select, textarea {
  border: none !important;
  outline: none !important;
  background: transparent;
  font-family: inherit;
  appearance: none;
  -webkit-appearance: none;
}
:root {
  font-family: "Segoe UI", Inter, Avenir, Helvetica, Arial, sans-serif;
  font-size: 15px; line-height: 1.5;
  color: #1a1a2e; background-color: #f0f2f5;
  transition: color 0.3s, background-color 0.3s;
  overflow: hidden;
}
:root.dark {
  color: #e4e6eb; background-color: #18191a;
}

/* 全局隐藏 html 和 body 滚动条 */
html::-webkit-scrollbar, body::-webkit-scrollbar {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
}

/* 列表内部滚动条样式 */
.group-list::-webkit-scrollbar, .todo-list::-webkit-scrollbar {
  width: 6px;
}
.group-list::-webkit-scrollbar-track, .todo-list::-webkit-scrollbar-track {
  background: transparent;
}
.group-list::-webkit-scrollbar-thumb, .todo-list::-webkit-scrollbar-thumb {
  background: #d0d0d0;
  border-radius: 3px;
}
.group-list::-webkit-scrollbar-thumb:hover, .todo-list::-webkit-scrollbar-thumb:hover {
  background: #b0b0b0;
}

/* ===== 自定义标题栏（全局） ===== */
.titlebar {
  display: flex !important;
  flex-wrap: nowrap !important;
  align-items: center;
  justify-content: space-between;
  height: 46px !important;
  min-height: 46px;
  padding: 0 4px 0 12px;
  background: #e8e8e8;
  border-bottom: 1px solid #d0d0d0;
  flex-shrink: 0;
  user-select: none;
  transition: background 0.3s;
  width: 100%;
}
.titlebar-left {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.titlebar-title {
  font-size: 0.8em;
  font-weight: 600;
  color: #555;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.titlebar-right {
  display: flex !important;
  flex-wrap: nowrap !important;
  align-items: center;
  flex-shrink: 0;
}
.tb-btn {
  width: 36px;
  height: 30px;
  border: none !important;
  outline: none !important;
  background: transparent;
  color: #555;
  font-size: 0.75em;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s;
  flex-shrink: 0;
}
.tb-btn:hover { background: rgba(0,0,0,0.08); }
.tb-btn.close:hover { background: #e81123; color: #fff; }
.tb-sep {
  color: #ccc;
  font-size: 0.75em;
  margin: 0 20px;
  user-select: none;
  flex-shrink: 0;
}
:root.dark .titlebar { background: #1a1a1a; border-bottom-color: #2a2a2a; }
:root.dark .titlebar-title { color: #aaa; }
:root.dark .tb-btn { color: #aaa; }
:root.dark .tb-btn:hover { background: rgba(255,255,255,0.08); }
:root.dark .tb-btn.close:hover { background: #e81123; color: #fff; }
:root.dark .tb-sep { color: #444; }
</style>

<style scoped>
.layout {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* ========== 左栏：群组 ========== */
.col-groups {
  min-width: 140px;
  background: #fafafa;
  border-right: 1px solid #e8e8e8;
  display: flex; flex-direction: column;
  padding: 12px 0;
  flex-shrink: 0;
}

.col-resizer {
  width: 4px;
  cursor: col-resize;
  background: transparent;
  flex-shrink: 0;
  transition: background 0.15s;
}
.col-resizer:hover { background: #3b82f6; }

.col-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 14px; margin-bottom: 12px;
}
.col-header h2 { font-size: 0.9em; font-weight: 700; }

.icon-btn {
  width: 26px; height: 26px;
  border: none; border-radius: 7px;
  background: #eee; color: #555;
  font-size: 0.9em; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.icon-btn:hover { background: #3b82f6; color: #fff; }

.group-add-form {
  display: flex; gap: 5px;
  padding: 0 10px; margin-bottom: 10px;
}
.group-input {
  flex: 1; min-width: 0; padding: 5px 8px;
  border: 1.5px solid #ddd; border-radius: 6px;
  font-size: 0.8em; outline: none; background: #fff;
}
.group-input:focus { border-color: #3b82f6; }
.group-add-btn {
  width: 32px; height: 32px;
  border: none; border-radius: 8px;
  background: transparent; color: #3b82f6;
  font-size: 1.1em; font-weight: 600; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; transition: all 0.15s;
}
.group-add-btn:hover { background: #eef2ff; }

.group-list {
  list-style: none; flex: 1;
  overflow-y: auto; padding: 0 6px;
}

.group-item {
  display: flex; align-items: center; gap: 7px;
  padding: 8px 10px; border-radius: 8px;
  cursor: pointer; transition: all 0.15s;
  margin-bottom: 2px;
}
.group-item:hover { background: #f0f0f0; }
.group-item.active { background: #eef2ff; }
.group-item.dragging { opacity: 0.5; background: #e0e7ff; }

.group-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }
.group-name {
  flex: 1; font-size: 0.86em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.group-count {
  font-size: 0.7em; color: #aaa;
  background: #eee; padding: 0 6px;
  border-radius: 8px; font-weight: 600;
}
.group-item.active .group-count { background: #3b82f6; color: #fff; }

.group-edit-input {
  flex: 1; padding: 1px 5px;
  border: 1.5px solid #3b82f6; border-radius: 5px;
  font-size: 0.8em; outline: none; min-width: 0;
}

.group-actions { display: none; gap: 2px; }
.group-item:hover .group-actions { display: flex; }
.group-item:hover .group-count { display: none; }

.act-btn {
  width: 20px; height: 20px;
  border: none; border-radius: 5px;
  background: transparent; color: #999;
  font-size: 0.68em; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
}
.act-btn:hover { background: #ddd; color: #333; }
.act-btn.del:hover { background: #fee2e2; color: #ef4444; }

/* ========== 中栏：任务列表 ========== */
.col-tasks {
  width: 320px; min-width: 280px;
  border-right: 1px solid #e8e8e8;
  display: flex; flex-direction: column;
  padding: 20px 16px;
  background: #fff;
}

.col-tasks-header {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 16px;
}
.col-tasks-header h1 {
  display: flex; align-items: center; gap: 8px;
  font-size: 1.15em; font-weight: 700;
}
.header-dot { width: 11px; height: 11px; border-radius: 50%; }
.task-total { font-size: 0.8em; color: #999; }

.add-form { display: flex; gap: 6px; margin-bottom: 14px; }
.add-input {
  flex: 1; padding: 8px 12px;
  border: 1.5px solid #e0e0e0; border-radius: 9px;
  font-size: 0.88em; background: #fafafa;
  transition: border-color 0.2s; outline: none;
}
.add-input:focus { border-color: #3b82f6; background: #fff; }
.add-btn {
  width: 32px; height: 32px;
  border: none; border-radius: 8px;
  background: transparent; color: #3b82f6;
  font-size: 1.1em; font-weight: 600; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; transition: all 0.15s;
}
.add-btn:hover { background: #eef2ff; }

.todo-list {
  list-style: none; flex: 1;
  overflow-y: auto;
  display: flex; flex-direction: column; gap: 4px;
  padding-left: 0;
}

.todo-item {
  display: flex; align-items: center; gap: 10px;
  padding: 10px 12px; border-radius: 10px;
  cursor: pointer; transition: all 0.15s;
  border: 1.5px solid transparent;
}
.todo-item:hover { background: #f8f8f8; }
.todo-item.active {
  background: #eef2ff;
  border-color: #c7d2fe;
}
.todo-item.done { opacity: 0.6; }
.todo-item.dragging { opacity: 0.4; background: #eef2ff; border: 1.5px dashed #a5b4fc; }
.todo-item.drop-target { box-shadow: 0 -2px 0 0 #3b82f6; }

.todo-check {
  position: relative;
  display: flex; align-items: center; justify-content: center;
  width: 18px; height: 18px; flex-shrink: 0; cursor: pointer;
}
.todo-check input { position: absolute; opacity: 0; width: 0; height: 0; }
.checkmark {
  width: 17px; height: 17px;
  border: 2px solid #ccc; border-radius: 5px;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.2s;
}
.todo-check input:checked ~ .checkmark { background: #22c55e; border-color: #22c55e; }
.todo-check input:checked ~ .checkmark::after {
  content: "✓"; color: #fff; font-size: 11px; font-weight: 700;
}
.todo-check.big { width: 22px; height: 22px; }
.todo-check.big .checkmark { width: 20px; height: 20px; border-radius: 6px; }
.todo-check.big input:checked ~ .checkmark::after { font-size: 13px; }

.todo-info {
  flex: 1; display: flex; flex-direction: column;
  gap: 3px; min-width: 0;
}
.todo-title {
  font-size: 0.88em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.todo-title.crossed { text-decoration: line-through; color: #aaa; }

.todo-status-tag {
  font-size: 0.7em; font-weight: 600;
  padding: 1px 8px; border-radius: 6px;
  align-self: flex-start;
}

.todo-meta {
  display: flex; align-items: center; gap: 8px;
}
.todo-date {
  font-size: 0.7em; color: #bbb;
}

.created-at-value {
  font-size: 0.8em; color: #999;
  flex-shrink: 0;
}

.delete-btn {
  width: 22px; height: 22px;
  border: none; border-radius: 6px;
  background: transparent; color: #ccc;
  font-size: 0.75em; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; transition: all 0.15s;
}
.delete-btn:hover { background: #fee2e2; color: #ef4444; }

.empty-tip { text-align: center; color: #bbb; padding: 28px 0; font-size: 0.88em; }
.col-footer { text-align: center; padding-top: 12px; color: #aaa; font-size: 0.78em; border-top: 1px solid #f0f0f0; }

/* ========== 右栏：任务详情 ========== */
.col-detail {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column;
  padding: 20px 24px;
  overflow-y: hidden;
  background: #f8f9fa;
}

.detail-top { margin-bottom: 16px; }
.detail-group-badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 4px 12px; border-radius: 12px;
  font-size: 0.78em; font-weight: 600;
}
.badge-dot { width: 7px; height: 7px; border-radius: 50%; }

.detail-card {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column;
  background: #fff;
  border-radius: 14px;
  padding: 24px;
  box-shadow: 0 1px 6px rgba(0,0,0,0.05);
}

.detail-title-row {
  display: flex; align-items: center; gap: 12px;
  margin-bottom: 16px; 
  /* padding-bottom: 16px; */
  border-bottom: 1px solid #f0f0f0;
  flex-shrink: 0;
}
.detail-title-input {
  flex: 1; font-size: 1.2em; font-weight: 700;
  border: none; outline: none; background: transparent;
  padding: 4px 8px; border-radius: 6px;
  transition: background 0.2s;
}
.detail-title-input:focus {
  background: #f0f2f5;
}
.detail-title-input.crossed {
  text-decoration: line-through; color: #999;
}

.detail-fields { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 16px; }

.field {
  display: flex; align-items: center; gap: 12px;
}
.field label {
  /* width: 50px;  */
  flex-shrink: 0;
  font-size: 0.82em; color: #888; font-weight: 600;
}
.field.full { flex-direction: column; align-items: flex-start; }
.field.full label { width: auto; margin-bottom: 6px; }

/* 步骤区域：自动撑开剩余高度，超出滚动 */
.steps-field {
  flex: 1; min-height: 120px;
  align-items: stretch;
}
.steps-field .steps-header { flex-shrink: 0; }

.status-select {
  /* padding: 5px 10px;  */
  border: 1.5px solid #e0e0e0;
  border-radius: 8px; font-size: 0.85em; font-weight: 600;
  cursor: pointer; background: #fff; outline: none; appearance: auto;
  flex-shrink: 0;
}
.status-select:hover, .status-select:focus { border-color: #3b82f6; }

.note-area {
  width: 100%; padding: 10px 12px;
  border: 1.5px solid #e0e0e0; border-radius: 10px;
  font-size: 0.88em; font-family: inherit;
  resize: vertical; outline: none; transition: border-color 0.2s;
}
.note-area:focus { border-color: #3b82f6; }

/* 步骤区域 */
.steps-header {
  width: 100%;
  display: flex; align-items: center; gap: 10px;
  justify-content: space-between;
  margin-bottom: 8px;
}
.steps-header label {
  width: auto !important; margin-bottom: 0 !important;
  font-size: 0.82em; color: #888; font-weight: 600;
}
.step-progress {
  font-size: 0.72em; color: #aaa;
  background: #f0f0f0; padding: 1px 8px;
  margin: 0 8px;
  border-radius: 8px; font-weight: 600;
}
.step-add-btn {
  margin-left: auto; padding: 3px 12px;
  border: none; border-radius: 6px;
  background: #eef2ff; color: #3b82f6;
  font-size: 0.75em; font-weight: 600; cursor: pointer;
  transition: all 0.15s;
}
.step-add-btn:hover { background: #3b82f6; color: #fff; }

.steps-list {
  display: flex; flex-direction: column; gap: 6px;
  width: 100%;
  flex: 1; min-height: 0;
  overflow-y: auto;
}
.steps-list::-webkit-scrollbar { width: 6px; }
.steps-list::-webkit-scrollbar-track { background: transparent; }
.steps-list::-webkit-scrollbar-thumb { background: #d0d0d0; border-radius: 3px; }
.steps-list::-webkit-scrollbar-thumb:hover { background: #b0b0b0; }
:root.dark .steps-list::-webkit-scrollbar-thumb { background: #3a3a3a; }
:root.dark .steps-list::-webkit-scrollbar-thumb:hover { background: #555; }
.step-item {
  display: flex; align-items: center; gap: 8px;
  padding: 6px 10px; border-radius: 8px;
  background: #f8f9fa; transition: background 0.15s;
  flex-shrink: 0;
  cursor: grab;
}
.step-item:active { cursor: grabbing; }
.step-item:hover { background: #f0f2f5; }
.step-item.dragging { opacity: 0.4; background: #eef2ff; border: 1.5px dashed #a5b4fc; }
.step-item.drop-target { box-shadow: 0 -2px 0 0 #3b82f6; }
.step-input {
  flex: 1; font-size: 0.85em; padding: 4px 6px;
  border-radius: 5px; background: transparent;
  transition: background 0.2s;
}
.step-input:focus { background: #fff; }
.step-input.crossed { text-decoration: line-through; color: #aaa; }
.step-del-btn {
  width: 20px; height: 20px;
  border: none; border-radius: 5px;
  background: transparent; color: #ccc;
  font-size: 0.7em; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; transition: all 0.15s;
}
.step-del-btn:hover { background: #fee2e2; color: #ef4444; }

.no-detail {
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  height: 100%; color: #bbb; gap: 8px;
}
.no-detail-icon { font-size: 2.5em; }
.no-detail p { font-size: 0.9em; }

/* ========== 暗色模式 ========== */
:root.dark .col-groups { background: #1a1a1a; border-right-color: #2a2a2a; }
:root.dark .col-resizer:hover { background: #3b82f6; }
:root.dark .icon-btn { background: #2a2a2a; color: #aaa; }
:root.dark .icon-btn:hover { background: #3b82f6; color: #fff; }
:root.dark .group-input { background: #2a2a2a; border-color: #3a3a3a; color: #e4e6eb; }
:root.dark .group-item:hover { background: #252525; }
:root.dark .group-item.active { background: #1e2a4a; }
:root.dark .group-count { background: #2a2a2a; color: #777; }
:root.dark .group-item.active .group-count { background: #3b82f6; color: #fff; }
:root.dark .act-btn:hover { background: #333; color: #ddd; }
:root.dark .act-btn.del:hover { background: #3b1a1a; color: #ef4444; }

:root.dark .col-tasks { background: #1e1e1e; border-right-color: #2a2a2a; }
:root.dark .add-input { background: #2a2a2a; border-color: #3a3a3a; color: #e4e6eb; }
:root.dark .add-input:focus { background: #1e1e1e; border-color: #3b82f6; }
:root.dark .todo-item:hover { background: #252525; }
:root.dark .todo-item.active { background: #1e2a4a; border-color: #3b4d8a; }
:root.dark .todo-item.dragging { background: #1e2a4a; border-color: #3b4d8a; }
:root.dark .todo-item.drop-target { box-shadow: 0 -2px 0 0 #5b8cff; }
:root.dark .checkmark { border-color: #555; }
:root.dark .todo-title.crossed { color: #666; }
:root.dark .delete-btn:hover { background: #3b1a1a; }
:root.dark .col-footer { border-top-color: #2a2a2a; }

:root.dark .col-detail { background: #161616; }
:root.dark .detail-card { background: #1e1e1e; box-shadow: 0 1px 6px rgba(0,0,0,0.3); }
:root.dark .detail-title-row { border-bottom-color: #2a2a2a; }
:root.dark .detail-title.crossed { color: #666; }
:root.dark .detail-title-input { color: #e4e6eb; }
:root.dark .detail-title-input.crossed { color: #666; }
:root.dark .status-select { background: #2a2a2a; border-color: #3a3a3a; color: #e4e6eb; }
:root.dark .note-area { background: #2a2a2a; border-color: #3a3a3a; color: #e4e6eb; }
:root.dark .note-area:focus { border-color: #3b82f6; }
:root.dark .step-progress { background: #2a2a2a; color: #777; }
:root.dark .step-add-btn { background: #1e2a4a; color: #6b8cff; }
:root.dark .step-add-btn:hover { background: #3b82f6; color: #fff; }
:root.dark .step-item { background: #252525; }
:root.dark .step-item:hover { background: #2a2a2a; }
:root.dark .step-item.dragging { background: #1e2a4a; }
:root.dark .step-input { color: #e4e6eb; }
:root.dark .step-input:focus { background: #1a1a1a; }
:root.dark .step-input::placeholder { color: #666; }
:root.dark .step-input.crossed { color: #555; }
:root.dark .step-del-btn:hover { background: #3b1a1a; color: #ef4444; }

:root.dark .no-detail { color: #555; }
:root.dark .empty-tip { color: #555; }
:root.dark .col-footer { color: #666; }
:root.dark .task-total { color: #666; }
:root.dark .todo-status-tag { opacity: 0.85; }
:root.dark .todo-date { color: #555; }
:root.dark .created-at-value { color: #777; }
:root.dark .detail-group-badge { opacity: 0.9; }
:root.dark .group-add-btn:hover { background: #1e2a4a; }
:root.dark .add-btn:hover { background: #1e2a4a; }
</style>
