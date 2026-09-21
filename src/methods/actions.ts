import { ref, computed } from "vue";
import type { Step, Todo, TodoGroup } from "../types";
import {
  groupColors,
  groups,
  todos,
  ids,
  selectedGroupId,
  selectedTodoId,
  selectedTodo,
  currentGroupTodos,
} from "./state";

// ===== 表单输入态 =====
export const newTitle = ref("");
export const newGroupName = ref("");
export const editingGroupId = ref<number | null>(null);
export const editingGroupName = ref("");

// ===== 选择 =====
export function selectGroup(id: number) {
  selectedGroupId.value = id;
  selectedTodoId.value = null;
}

export function selectTodo(id: number) {
  selectedTodoId.value = id;
}

export function groupCount(groupId: number) {
  return todos.value.filter((t) => t.groupId === groupId).length;
}

// ===== 群组增删改 =====
export function addGroup() {
  const name = newGroupName.value.trim();
  if (!name) return;
  const color = groupColors[groups.value.length % groupColors.length];
  groups.value.push({ id: ids.group++, name, color });
  newGroupName.value = "";
}

export function startEditGroup(group: TodoGroup) {
  editingGroupId.value = group.id;
  editingGroupName.value = group.name;
}

export function saveEditGroup() {
  const name = editingGroupName.value.trim();
  if (!name || editingGroupId.value === null) return;
  const g = groups.value.find((g) => g.id === editingGroupId.value);
  if (g) g.name = name;
  editingGroupId.value = null;
}

export function deleteGroup(id: number) {
  if (groups.value.length <= 1) return;
  groups.value = groups.value.filter((g) => g.id !== id);
  todos.value = todos.value.filter((t) => t.groupId !== id);
  if (selectedGroupId.value === id) {
    selectedGroupId.value = groups.value[0]?.id ?? 1;
    selectedTodoId.value = null;
  }
}

// ===== 任务增删改 =====
export function addTodo() {
  const title = newTitle.value.trim();
  if (!title) return;
  todos.value.push({
    id: ids.todo++,
    title,
    status: "not_started",
    groupId: selectedGroupId.value,
    note: "",
    steps: [{ id: ids.step++, text: "", completed: false }],
    createdAt: new Date().toISOString(),
  });
  newTitle.value = "";
}

export function toggleTodo(todo: Todo) {
  todo.status = todo.status === "completed" ? "not_started" : "completed";
}

export function removeTodo(id: number) {
  todos.value = todos.value.filter((t) => t.id !== id);
  if (selectedTodoId.value === id) selectedTodoId.value = null;
}

// ===== 步骤增删改 =====
export function addStep(todo: Todo) {
  todo.steps.push({ id: ids.step++, text: "", completed: false });
}

export function removeStep(todo: Todo, stepId: number) {
  if (todo.steps.length <= 1) return;
  todo.steps = todo.steps.filter((s) => s.id !== stepId);
}

export function toggleStep(step: Step) {
  step.completed = !step.completed;
}

// ===== 统计 =====
export const statusCounts = computed(() => {
  const base = currentGroupTodos.value;
  return {
    all: base.length,
    not_started: base.filter((t) => t.status === "not_started").length,
    in_progress: base.filter((t) => t.status === "in_progress").length,
    completed: base.filter((t) => t.status === "completed").length,
  };
});

export const stepProgress = computed(() => {
  const todo = selectedTodo.value;
  if (!todo) return { done: 0, total: 0 };
  const total = todo.steps.length;
  const done = todo.steps.filter((s) => s.completed).length;
  return { done, total };
});
