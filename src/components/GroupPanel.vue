<script setup lang="ts">
import { nextTick, ref } from "vue";
import { useTodoStore } from "../stores/todo";
import { useUiStore } from "../stores/ui";
import { usePointerSort } from "../composables/usePointerSort";

const store = useTodoStore();
const ui = useUiStore();

// 表单与行内改名属于本组件的局部 UI 态，不进 store
const draftName = ref("");
const editingId = ref<number | null>(null);
const editingName = ref("");

const listEl = ref<HTMLElement | null>(null);
const { dragIndex, dropIndex, dropAtEnd, onPointerDown } = usePointerSort({
  listEl,
  itemSelector: ".group-item",
  onDrop: (from, to) => store.moveGroup(from, to),
});

function submitGroup() {
  store.addGroup(draftName.value);
  draftName.value = "";
}

function startEdit(id: number, name: string) {
  editingId.value = id;
  editingName.value = name;
  // autofocus 对 v-if 动态插入的节点无效，需渲染后手动聚焦
  nextTick(() => {
    const input = listEl.value?.querySelector<HTMLInputElement>(".group-edit-input");
    if (!input) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
}

/** enter 与 blur 都会触发，先取走 id 再复位，避免重复提交 */
function saveEdit() {
  const id = editingId.value;
  if (id === null) return;
  editingId.value = null;
  store.renameGroup(id, editingName.value);
}
</script>

<template>
  <aside class="col-groups" :style="{ width: ui.groupColWidth + 'px' }">
    <form class="group-add-form" @submit.prevent="submitGroup">
      <input v-model="draftName" placeholder="新群组名称..." class="group-input" />
      <button type="submit" class="group-add-btn">＋</button>
    </form>

    <ul ref="listEl" class="group-list">
      <li
        v-for="(group, index) in store.groups"
        :key="group.id"
        :class="[
          'group-item',
          {
            active: store.selectedGroupId === group.id,
            dragging: dragIndex === index,
            'drop-target': dropIndex === index,
            'drop-last': dropAtEnd && index === store.groups.length - 1,
          },
        ]"
        @click="store.selectGroup(group.id)"
        @pointerdown="onPointerDown($event, index)"
      >
        <span class="group-dot" :style="{ background: group.color }"></span>

        <input
          v-if="editingId === group.id"
          v-model="editingName"
          class="group-edit-input"
          @click.stop
          @keyup.enter="saveEdit"
          @keyup.esc="editingId = null"
          @blur="saveEdit"
        />
        <span v-else class="group-name">{{ group.name }}</span>

        <span class="group-count">{{ store.groupCounts[group.id] ?? 0 }}</span>

        <div class="group-actions">
          <button class="act-btn" title="重命名" @click.stop="startEdit(group.id, group.name)">✎</button>
          <button
            v-if="store.groups.length > 1"
            class="act-btn del"
            title="删除"
            @click.stop="store.deleteGroup(group.id)"
          >
            ✕
          </button>
        </div>
      </li>
    </ul>
  </aside>
</template>

<style lang="scss" scoped src="../styles/groups.scss"></style>
