<script setup lang="ts">
import { onMounted, onScopeDispose } from "vue";
import { useUiStore } from "../stores/ui";
import {
  closeWin,
  isMaximized,
  minimizeWin,
  openExtraWindow,
  toggleMaximizeWin,
  trackMaximized,
} from "../methods/window";

const ui = useUiStore();

// 双击标题栏最大化时组件收不到点击，需监听窗口尺寸变化才能同步 □ / ❐ 图标
let unlisten: (() => void) | null = null;
onMounted(async () => {
  unlisten = await trackMaximized();
});
onScopeDispose(() => unlisten?.());

function newWindow() {
  void openExtraWindow();
}
</script>

<template>
  <div class="titlebar" data-tauri-drag-region>
    <div class="titlebar-left" data-tauri-drag-region>
      <span class="titlebar-title">📋 Todo 任务管理</span>
    </div>

    <div class="titlebar-right">
      <button class="tb-btn" title="新开一个窗口" @click="newWindow">⧉</button>
      <button
        class="tb-btn"
        :title="ui.theme === 'light' ? '切换暗色模式' : '切换浅色模式'"
        @click="ui.toggleTheme()"
      >
        {{ ui.theme === 'light' ? '🌙' : '☀️' }}
      </button>
      <span class="tb-sep">|</span>
      <button class="tb-btn" title="最小化" @click="minimizeWin">─</button>
      <button class="tb-btn" title="最大化 / 还原" @click="toggleMaximizeWin">
        {{ isMaximized ? '❐' : '□' }}
      </button>
      <button class="tb-btn close" title="关闭" @click="closeWin">✕</button>
    </div>
  </div>
</template>

<style lang="scss" scoped src="../styles/titlebar.scss"></style>
