<script setup lang="ts">
import type { TodoStatus } from "./types";
import {
  useAppState,
  groups,
  theme,
  selectedGroupId,
  selectedTodoId,
  selectedGroup,
  selectedTodo,
  currentGroupTodos,
  toggleTheme,
} from "./methods/state";
import {
  newTitle,
  newGroupName,
  editingGroupId,
  editingGroupName,
  selectGroup,
  selectTodo,
  groupCount,
  addGroup,
  startEditGroup,
  saveEditGroup,
  deleteGroup,
  addTodo,
  toggleTodo,
  removeTodo,
  addStep,
  removeStep,
  toggleStep,
  statusCounts,
  stepProgress,
} from "./methods/actions";
import {
  groupColWidth,
  startResize,
  dragGroupIndex,
  onGroupDragStart,
  onGroupDragOver,
  onGroupDragEnter,
  onGroupDrop,
  onGroupDragEnd,
  dragTodoIndex,
  hoverTodoIndex,
  onTodoDragStart,
  onTodoDragOver,
  onTodoDragEnter,
  onTodoDrop,
  onTodoListDrop,
  onTodoDragEnd,
  dragStepIndex,
  hoverStepIndex,
  onStepDragStart,
  onStepDragOver,
  onStepDragEnter,
  onStepDrop,
  onStepListDrop,
  onStepDragEnd,
} from "./methods/drag";
import {
  isMaximized,
  minimizeWin,
  toggleMaximizeWin,
  closeWin,
} from "./methods/window";
import { statusLabel, statusColor, formatDate } from "./methods/format";

// 初始化：加载持久化数据并注册自动保存
useAppState();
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
          @drop="onTodoDrop($event)"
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

<style lang="scss" src="./styles/global.scss"></style>
<style lang="scss" scoped src="./styles/layout.scss"></style>
<style lang="scss" scoped src="./styles/groups.scss"></style>
<style lang="scss" scoped src="./styles/tasks.scss"></style>
<style lang="scss" scoped src="./styles/detail.scss"></style>
