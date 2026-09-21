import { ref, nextTick } from "vue";
import type { Todo } from "../types";
import { groups, todos, currentGroupTodos } from "./state";

// ===== 群组栏宽度拖拽 =====
export const groupColWidth = ref(180);

export function startResize(e: MouseEvent) {
  e.preventDefault();
  const startX = e.clientX;
  const startWidth = groupColWidth.value;
  function onMove(ev: MouseEvent) {
    groupColWidth.value = Math.max(140, Math.min(320, startWidth + ev.clientX - startX));
  }
  function onUp() {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
  }
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

/** FLIP 动画：先换位，再让列表内各元素从旧位置平滑移动到新位置；done 在全部动画结束后回调 */
export function flipMoveList(list: HTMLElement | null, mutate: () => void, done?: () => void) {
  if (!list) { mutate(); done?.(); return; }
  const items = "[data-step-id], [data-todo-id]";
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
      el.style.transition = "";
      el.style.transform = "";
      el.style.transform = `translateY(${dy}px)`;
      void el.offsetWidth;
      el.style.transition = "transform 0.24s cubic-bezier(0.2, 0.6, 0.35, 1)";
      el.style.transform = "";
      pending++;
      const clean = (ev: TransitionEvent) => {
        if (ev.propertyName !== "transform") return;
        el.style.transition = "";
        el.removeEventListener("transitionend", clean);
        if (--pending === 0) finish();
      };
      el.addEventListener("transitionend", clean);
    });
    if (pending > 0) setTimeout(finish, 350);
    else finish();
  });
}

// ===== 群组拖拽排序 =====
export const dragGroupIndex = ref<number | null>(null);

export function onGroupDragStart(e: DragEvent, index: number) {
  dragGroupIndex.value = index;
  e.dataTransfer!.effectAllowed = "move";
  e.dataTransfer!.setData("text/plain", String(index));
}

export function onGroupDragOver(e: DragEvent) {
  e.preventDefault();
  e.dataTransfer!.dropEffect = "move";
}

export function onGroupDragEnter(e: DragEvent, index: number) {
  e.preventDefault();
  if (dragGroupIndex.value === null || dragGroupIndex.value === index) return;
  const dragged = groups.value[dragGroupIndex.value];
  groups.value.splice(dragGroupIndex.value, 1);
  groups.value.splice(index, 0, dragged);
  dragGroupIndex.value = index;
}

export function onGroupDrop(e: DragEvent) {
  e.preventDefault();
  dragGroupIndex.value = null;
}

export function onGroupDragEnd() {
  dragGroupIndex.value = null;
}

// ===== 任务拖拽排序 =====
export const dragTodoIndex = ref<number | null>(null);
export const hoverTodoIndex = ref<number | null>(null);

export function onTodoDragStart(e: DragEvent, index: number) {
  dragTodoIndex.value = index;
  hoverTodoIndex.value = index;
  e.dataTransfer!.effectAllowed = "move";
  e.dataTransfer!.setData("text/plain", String(index));
}

export function onTodoDragOver(e: DragEvent) {
  e.preventDefault();
  e.dataTransfer!.dropEffect = "move";
}

export function onTodoDragEnter(e: DragEvent, index: number) {
  e.preventDefault();
  // 拖动过程中只记录悬停位置做视觉提示，释放时才换位，避免持续重排抖动
  hoverTodoIndex.value = index;
}

export function onTodoDrop(e: DragEvent) {
  e.preventDefault();
  e.stopPropagation();
  const from = dragTodoIndex.value;
  const hover = hoverTodoIndex.value;
  if (from === null || hover === null) return;
  const visible = currentGroupTodos.value;
  const fromGlobal = todos.value.findIndex((t) => t.id === visible[from].id);
  let toGlobal = todos.value.findIndex((t) => t.id === visible[hover].id);
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  if (e.clientY > rect.top + rect.height / 2 && toGlobal < todos.value.length - 1) toGlobal += 1;
  flipMoveList(document.querySelector(".todo-list"), () => {
    const [dragged] = todos.value.splice(fromGlobal, 1);
    todos.value.splice(toGlobal, 0, dragged);
  }, () => {
    dragTodoIndex.value = null;
    hoverTodoIndex.value = null;
  });
}

export function onTodoListDrop(e: DragEvent) {
  e.preventDefault();
  const from = dragTodoIndex.value;
  if (from === null || hoverTodoIndex.value === null) return;
  const visible = currentGroupTodos.value;
  const draggedTodo = visible[from];
  const fromGlobal = todos.value.findIndex((t) => t.id === draggedTodo.id);
  let lastInGroup = fromGlobal;
  todos.value.forEach((t, i) => { if (t.groupId === draggedTodo.groupId) lastInGroup = i; });
  const toGlobal = Math.min(Math.max(lastInGroup, fromGlobal), todos.value.length - 1);
  flipMoveList(document.querySelector(".todo-list"), () => {
    const [dragged] = todos.value.splice(fromGlobal, 1);
    todos.value.splice(toGlobal, 0, dragged);
  }, () => {
    dragTodoIndex.value = null;
    hoverTodoIndex.value = null;
  });
}

export function onTodoDragEnd() {
  dragTodoIndex.value = null;
  hoverTodoIndex.value = null;
}

// ===== 步骤拖拽排序 =====
export const dragStepIndex = ref<number | null>(null);
export const hoverStepIndex = ref<number | null>(null);

export function onStepDragStart(e: DragEvent, index: number) {
  dragStepIndex.value = index;
  hoverStepIndex.value = index;
  e.dataTransfer!.effectAllowed = "move";
  e.dataTransfer!.setData("text/plain", String(index));
}

export function onStepDragOver(e: DragEvent) {
  e.preventDefault();
  e.dataTransfer!.dropEffect = "move";
}

export function onStepDragEnter(e: DragEvent, index: number) {
  e.preventDefault();
  hoverStepIndex.value = index;
}

function moveStepTo(todo: Todo, from: number, to: number) {
  if (from === to) return;
  flipMoveList(document.querySelector(".steps-list"), () => {
    const [dragged] = todo.steps.splice(from, 1);
    todo.steps.splice(to, 0, dragged);
  });
}

export function onStepDrop(e: DragEvent, todo: Todo) {
  e.preventDefault();
  if (dragStepIndex.value === null) return;
  let to = hoverStepIndex.value ?? dragStepIndex.value;
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  if (e.clientY > rect.top + rect.height / 2 && to < todo.steps.length - 1) to += 1;
  moveStepTo(todo, dragStepIndex.value, to);
  dragStepIndex.value = null;
  hoverStepIndex.value = null;
}

export function onStepListDrop(e: DragEvent, todo: Todo) {
  e.preventDefault();
  if (dragStepIndex.value === null) return;
  moveStepTo(todo, dragStepIndex.value, todo.steps.length - 1);
  dragStepIndex.value = null;
  hoverStepIndex.value = null;
}

export function onStepDragEnd() {
  dragStepIndex.value = null;
  hoverStepIndex.value = null;
}
