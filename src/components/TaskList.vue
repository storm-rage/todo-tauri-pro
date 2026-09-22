<script setup lang="ts">
import { computed, ref } from "vue";
import { useTodoStore } from "../stores/todo";
import { usePointerSort } from "../composables/usePointerSort";
import { formatDate, statusColor, statusLabel } from "../methods/format";

const store = useTodoStore();

const draftTitle = ref("");
const listEl = ref<HTMLElement | null>(null);
const todos = computed(() => store.currentGroupTodos);

const { dragIndex, dropIndex, dropAtEnd, onPointerDown } = usePointerSort({
  listEl,
  itemSelector: ".todo-item",
  onDrop: (from, to) => store.moveTodo(from, to),
});

function submitTodo() {
  store.addTodo(draftTitle.value);
  draftTitle.value = "";
}
</script>

<template>
  <section class="col-tasks">
    <header class="col-tasks-header">
      <h1>
        <span class="header-dot" :style="{ background: store.selectedGroup?.color }"></span>
        {{ store.selectedGroup?.name }}
      </h1>
      <span class="task-total">{{ store.statusCounts.all }} 项</span>
    </header>

    <form class="add-form" @submit.prevent="submitTodo">
      <input v-model="draftTitle" placeholder="输入新任务..." class="add-input" />
      <button type="submit" class="add-btn">＋</button>
    </form>

    <ul ref="listEl" class="todo-list">
      <li
        v-for="(todo, index) in todos"
        :key="todo.id"
        :class="[
          'todo-item',
          {
            active: store.selectedTodoId === todo.id,
            done: todo.status === 'completed',
            dragging: dragIndex === index,
            'drop-target': dropIndex === index,
            'drop-last': dropAtEnd && index === todos.length - 1,
          },
        ]"
        @click="store.selectTodo(todo.id)"
        @pointerdown="onPointerDown($event, index)"
      >
        <label class="todo-check" @click.stop>
          <input
            type="checkbox"
            :checked="todo.status === 'completed'"
            @change="store.toggleTodo(todo)"
          />
          <span class="checkmark"></span>
        </label>

        <div class="todo-info">
          <span :class="['todo-title', { crossed: todo.status === 'completed' }]">{{ todo.title }}</span>
          <div class="todo-meta">
            <span
              class="todo-status-tag"
              :style="{ color: statusColor[todo.status], background: statusColor[todo.status] + '18' }"
            >
              {{ statusLabel[todo.status] }}
            </span>
            <span v-if="todo.createdAt" class="todo-date">{{ formatDate(todo.createdAt) }}</span>
          </div>
        </div>

        <button class="delete-btn" title="删除任务" @click.stop="store.removeTodo(todo.id)">✕</button>
      </li>
      <li v-if="todos.length === 0" class="empty-tip">暂无任务</li>
    </ul>

    <footer class="col-footer">
      已完成 {{ store.statusCounts.completed }} / {{ store.statusCounts.all }}
    </footer>
  </section>
</template>

<style lang="scss" scoped src="../styles/tasks.scss"></style>
