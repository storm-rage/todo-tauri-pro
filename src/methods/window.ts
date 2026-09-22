import { ref } from "vue";
import { getCurrentWindow, type Window } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { flushAll } from "../services/storage";

/**
 * 惰性获取窗口句柄：模块加载时不碰 Tauri IPC，
 * 这样用浏览器预览页面也不会白屏，仅窗口按钮在纯 Web 环境下不可用。
 */
let cached: Window | null = null;
function win(): Window {
  return (cached ??= getCurrentWindow());
}

export const isMaximized = ref(false);

export async function updateMaximized() {
  isMaximized.value = await win().isMaximized();
}

/**
 * 跟踪窗口最大化状态（双击标题栏、Win 快捷键等都会改变），
 * 返回取消监听函数，供组件在卸载时调用。
 */
export async function trackMaximized(): Promise<() => void> {
  await updateMaximized();
  return win().onResized(() => {
    void updateMaximized();
  });
}

export function minimizeWin() {
  void win().minimize();
}

/** 图标由 onResized 监听刷新，此处不主动读取（读取会早于动画完成拿到旧值） */
export function toggleMaximizeWin() {
  void win().toggleMaximize();
}

export function closeWin() {
  void win().close();
}

let extraSeq = 0;

/**
 * 开一个额外的任务窗口：同一份 App.vue，数据靠「落盘 + 变更通知」保持一致，
 * 栏宽与选中态则每个窗口各自保留。label 只能含字母数字与 - / : _。
 */
export async function openExtraWindow(): Promise<void> {
  // 新窗口 init 直接读盘，先把本窗口防抖队列里的待写入数据落完，否则它会读到旧版
  await flushAll();
  const label = `todo-${Date.now().toString(36)}-${(extraSeq++).toString(36)}`;
  new WebviewWindow(label, {
    // 与 tauri.conf.json 里的 main 窗口保持一致（新建窗口不继承配置），
    // 自定义标题栏需要 decorations: false
    title: "tauri-pro",
    url: "/",
    width: 1000,
    height: 650,
    center: true,
    decorations: false,
    dragDropEnabled: false,
  });
}
