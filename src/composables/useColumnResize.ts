import { onScopeDispose, ref } from "vue";

export interface ColumnResizeOptions {
  min: number;
  max: number;
  /** 读取当前宽度 */
  current: () => number;
  /** 拖拽过程中实时写入 */
  onChange: (width: number) => void;
}

/**
 * 基于 Pointer Events 的分栏横向拖拽。
 * 改用 pointer 事件后，鼠标移出窗口甚至松开在别处都能正确结束（window 级监听 + pointerId 校验）。
 */
export function useColumnResize({ min, max, current, onChange }: ColumnResizeOptions) {
  const isResizing = ref(false);

  let startX = 0;
  let startWidth = 0;
  let pointerId = -1;

  const clamp = (w: number) => Math.round(Math.max(min, Math.min(max, w)));

  function onPointerMove(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    onChange(clamp(startWidth + ev.clientX - startX));
  }

  function stop(ev?: PointerEvent) {
    if (ev && ev.pointerId !== pointerId) return;
    if (pointerId === -1) return;
    pointerId = -1;
    isResizing.value = false;
    document.body.classList.remove("is-resizing");
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
  }

  /** 绑定到分隔条的 @pointerdown */
  function onPointerDown(ev: PointerEvent) {
    if (ev.pointerType === "touch" || ev.button !== 0) return;
    ev.preventDefault();
    pointerId = ev.pointerId;
    startX = ev.clientX;
    startWidth = current();
    isResizing.value = true;
    document.body.classList.add("is-resizing");
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  /** 键盘可访问性：方向键按 step 调整宽度 */
  function nudge(step: number) {
    onChange(clamp(current() + step));
  }

  onScopeDispose(stop);

  return { isResizing, onPointerDown, nudge };
}
