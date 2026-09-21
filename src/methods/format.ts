import type { TodoStatus } from "../types";

/** 状态显示文案 */
export const statusLabel: Record<TodoStatus, string> = {
  not_started: "未开始",
  in_progress: "进行中",
  completed: "已完成",
};

/** 状态主题色 */
export const statusColor: Record<TodoStatus, string> = {
  not_started: "#999",
  in_progress: "#3b82f6",
  completed: "#22c55e",
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** 格式化为 YYYY-MM-DD */
export function formatDate(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 格式化为 YYYY-MM-DD HH:mm */
export function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${formatDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
