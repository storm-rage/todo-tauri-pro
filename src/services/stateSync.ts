import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

/** 任务数据已变更，收到后应从磁盘重新加载 */
export const TODO_CHANGED = "app://todo-changed";
/** 主题已变更，收到后应从磁盘重新加载 */
export const THEME_CHANGED = "app://theme-changed";

/**
 * 同步策略：store 文件是唯一仲裁者，事件只作「重新加载」的触发器，不携带数据。
 * 这样即使某个事件丢失或乱序，下一次变更仍会让大家收敛到同一份文件内容，
 * 不会出现两个窗口各持一份全量快照互相覆盖的分叉。
 */

interface Signal {
  /** 发送方会话标识：Tauri 的 emit 会回送到自己的监听器，需自行过滤 */
  from: string;
  stamp: number;
}

const HAS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const HAS_CHANNEL = typeof BroadcastChannel !== "undefined";
const SELF = sessionId();

function sessionId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  if (!HAS_TAURI) return `tab:${rand}`;
  try {
    return `${getCurrentWebviewWindow().label}:${rand}`;
  } catch {
    return `tab:${rand}`;
  }
}

/** 当前生效的传输通道，排查「同步到底走没走」时用 */
export const SYNC_TRANSPORT: "tauri" | "broadcast-channel" | "none" = HAS_TAURI
  ? "tauri"
  : HAS_CHANNEL
    ? "broadcast-channel"
    : "none";

/** 浏览器预览下用同源多标签页代替多窗口，同步语义一致，便于验证 */
const channel = HAS_CHANNEL ? new BroadcastChannel("tauri-pro-sync") : null;

function send(event: string): void {
  const signal: Signal = { from: SELF, stamp: Date.now() };
  try {
    if (HAS_TAURI) {
      emit(event, signal).catch(() => {
        /* 窗口正在关闭等场景，不影响本地已完成的操作 */
      });
    } else {
      channel?.postMessage({ event, signal });
    }
  } catch {
    /* 无可用通道时静默退化为单窗口 */
  }
}

async function receive(event: string, handler: () => void): Promise<() => void> {
  let last = 0;
  const accept = (signal: Signal | undefined) => {
    if (!signal || signal.from === SELF || signal.stamp < last) return;
    last = signal.stamp;
    handler();
  };
  try {
    if (HAS_TAURI) {
      return await listen<Signal>(event, (e) => accept(e.payload));
    }
    if (!channel) return () => {};
    const onMessage = (e: MessageEvent) => {
      const msg = e.data as { event?: string; signal?: Signal } | null;
      if (msg?.event === event) accept(msg.signal);
    };
    channel.addEventListener("message", onMessage);
    return () => channel.removeEventListener("message", onMessage);
  } catch {
    return () => {};
  }
}

/** 通知其它窗口：本窗口刚写过 store 文件 */
export function notify(event: string): void {
  send(event);
}

/** 订阅其它窗口的变更通知（自身的回声会被过滤） */
export async function onNotify(event: string, handler: () => void): Promise<() => void> {
  return receive(event, handler);
}
