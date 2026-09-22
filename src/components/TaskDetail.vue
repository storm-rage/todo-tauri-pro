<script setup lang="ts">
import { computed, ref } from "vue";
import type { TodoStatus } from "../types";
import { useTodoStore } from "../stores/todo";
import { usePointerSort } from "../composables/usePointerSort";
import { statusColor, statusLabel } from "../methods/format";

const store = useTodoStore();

const STATUSES = ["not_started", "in_progress", "completed"] as const;

const todo = computed(() => store.selectedTodo);
const steps = computed(() => todo.value?.steps ?? []);

// 详情区的编辑直接映射到选中任务，避免模板里到处写 ($event.target as ...) 断言
const title = computed({
  get: () => todo.value?.title ?? "",
  set: (v) => {
    if (todo.value) todo.value.title = v;
  },
});
const note = computed({
  get: () => todo.value?.note ?? "",
  set: (v) => {
    if (todo.value) todo.value.note = v;
  },
});
const status = computed<TodoStatus>({
  get: () => todo.value?.status ?? "not_started",
  set: (v) => {
    if (todo.value) todo.value.status = v;
  },
});

const listEl = ref<HTMLElement | null>(null);
const { dragIndex, dropIndex, dropAtEnd, onPointerDown } = usePointerSort({
  listEl,
  itemSelector: ".step-item",
  // 步骤行内部基本被输入框占满（输入框需可正常选中文字），因此只能从手柄起拖
  handleSelector: ".step-drag-handle",
  onDrop: (from, to) => {
    if (todo.value) store.moveStep(todo.value, from, to);
  },
});

function toggleCompleted() {
  if (todo.value) store.toggleTodo(todo.value);
}

function appendStep() {
  if (todo.value) store.addStep(todo.value);
}

function dropStep(stepId: number) {
  if (todo.value) store.removeStep(todo.value, stepId);
}
</script>

<template>
  <section class="col-detail">
    <div v-if="todo" class="detail-card">
      <div class="detail-title-row">
        <label class="todo-check big" @click.stop>
          <input type="checkbox" :checked="todo.status === 'completed'" @change="toggleCompleted" />
          <span class="checkmark"></span>
        </label>
        <input
          v-model="title"
          class="detail-title-input"
          :class="{ crossed: todo.status === 'completed' }"
          placeholder="输入任务标题..."
        />
      </div>

      <div class="detail-fields">
        <div class="field full steps-field">
          <div class="steps-header">
            <div class="step-count">
              <label>步骤</label>
              <span class="step-progress">{{ store.stepProgress.done }}/{{ store.stepProgress.total }}</span>
              <button class="step-add-btn" @click="appendStep">＋ 添加步骤</button>
            </div>

            <select v-model="status" class="status-select" :style="{ color: statusColor[status] }">
              <option v-for="s in STATUSES" :key="s" :value="s">{{ statusLabel[s] }}</option>
            </select>
          </div>

          <ul ref="listEl" class="steps-list">
            <li
              v-for="(step, index) in steps"
              :key="step.id"
              :class="[
                'step-item',
                {
                  dragging: dragIndex === index,
                  'drop-target': dropIndex === index,
                  'drop-last': dropAtEnd && index === steps.length - 1,
                },
              ]"
              @pointerdown="onPointerDown($event, index)"
            >
              <span class="step-drag-handle" title="拖动排序">≡</span>
              <label class="todo-check" @click.stop>
                <input type="checkbox" :checked="step.completed" @change="store.toggleStep(step)" />
                <span class="checkmark"></span>
              </label>
              <input
                v-model="step.text"
                class="step-input"
                :class="{ crossed: step.completed }"
                placeholder="输入步骤内容..."
              />
              <button
                v-if="steps.length > 1"
                class="step-del-btn"
                title="删除步骤"
                @click.stop="dropStep(step.id)"
              >
                ✕
              </button>
            </li>
          </ul>
        </div>

        <div class="field full">
          <label>备注</label>
          <textarea v-model="note" class="note-area" placeholder="添加备注..." rows="3"></textarea>
        </div>
      </div>
    </div>

    <div v-else class="no-detail">
      <div class="no-detail-icon">📋</div>
      <p>选择一个任务查看详情</p>
    </div>
  </section>
</template>

<style lang="scss" scoped src="../styles/detail.scss"></style>
