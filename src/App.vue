<script setup lang="ts">
import { onMounted } from "vue";
import TitleBar from "./components/TitleBar.vue";
import GroupPanel from "./components/GroupPanel.vue";
import TaskList from "./components/TaskList.vue";
import TaskDetail from "./components/TaskDetail.vue";
import { useTodoStore } from "./stores/todo";
import { MAX_GROUP_WIDTH, MIN_GROUP_WIDTH, useUiStore } from "./stores/ui";
import { useColumnResize } from "./composables/useColumnResize";

const todoStore = useTodoStore();
const ui = useUiStore();

const { isResizing, onPointerDown, nudge } = useColumnResize({
  min: MIN_GROUP_WIDTH,
  max: MAX_GROUP_WIDTH,
  current: () => ui.groupColWidth,
  onChange: (w) => (ui.groupColWidth = w),
});

// 持久化数据在挂载后加载，加载完成前展示默认数据
onMounted(() => {
  void Promise.all([todoStore.init(), ui.init()]);
});
</script>

<template>
  <TitleBar />

  <div class="layout">
    <GroupPanel />

    <div
      class="col-resizer"
      :class="{ active: isResizing }"
      role="separator"
      aria-orientation="vertical"
      tabindex="0"
      title="拖动调整群组栏宽度"
      @pointerdown="onPointerDown"
      @keydown.left.prevent="nudge(-10)"
      @keydown.right.prevent="nudge(10)"
    ></div>

    <TaskList />
    <TaskDetail />
  </div>
</template>

<style lang="scss" src="./styles/global.scss"></style>
<style lang="scss" scoped src="./styles/layout.scss"></style>
