import { defineStore } from "pinia";
import { ref, watch } from "vue";
import type { UiLayout, Theme } from "../types";
import { KEYS, createDebouncedSaver, readKey, writeKey } from "../services/storage";
import { THEME_CHANGED, notify, onNotify } from "../services/stateSync";

export const MIN_GROUP_WIDTH = 140;
export const MAX_GROUP_WIDTH = 320;
export const DEFAULT_GROUP_WIDTH = 180;

const saveLayout = createDebouncedSaver<UiLayout>(KEYS.layout);

function clampWidth(w: number) {
  return Math.round(Math.max(MIN_GROUP_WIDTH, Math.min(MAX_GROUP_WIDTH, w)));
}

/** 界面态：主题跳窗口同步，左栏宽度每窗口独立 */
export const useUiStore = defineStore("ui", () => {
  const theme = ref<Theme>("light");
  const groupColWidth = ref(DEFAULT_GROUP_WIDTH);
  /** 最近一次已同步的主题，用于识别“从盘重载”引发的 watcher 触发 */
  let syncedTheme: Theme | "" = "";

  function applyTheme() {
    document.documentElement.classList.toggle("dark", theme.value === "dark");
  }

  function toggleTheme() {
    theme.value = theme.value === "light" ? "dark" : "light";
  }

  /** 拖拽过程中高频调用，内部走防抖落盘 */
  function setGroupColWidth(w: number) {
    groupColWidth.value = clampWidth(w);
  }

  /** 其它窗口改过主题：以文件里的值为准，先把 syncedTheme 对齐，避免本地再写回一次 */
  async function reloadTheme() {
    const saved = await readKey<Theme>(KEYS.theme);
    if (!saved) return;
    const changed = saved !== theme.value;
    syncedTheme = saved;
    if (changed) theme.value = saved;
  }

  async function init() {
    const [savedTheme, savedLayout] = await Promise.all([
      readKey<Theme>(KEYS.theme),
      readKey<UiLayout>(KEYS.layout),
    ]);
    if (savedTheme) theme.value = savedTheme;
    if (savedLayout?.groupColWidth) groupColWidth.value = clampWidth(savedLayout.groupColWidth);
    applyTheme();
    syncedTheme = theme.value;

    // 栏宽属于单窗口视图状态：只本地防抖落盘，不广播、不重载
    watch(groupColWidth, (v) => saveLayout({ groupColWidth: v }));

    // 主题是全局偏好：落盘后再通知其它窗口，对方重读时靠 syncedTheme 不会再写回
    watch(theme, async (v) => {
      applyTheme();
      if (v === syncedTheme) return;
      syncedTheme = v;
      await writeKey(KEYS.theme, v);
      notify(THEME_CHANGED);
    });

    await onNotify(THEME_CHANGED, () => void reloadTheme());
  }

  return { theme, groupColWidth, toggleTheme, setGroupColWidth, init };
});
