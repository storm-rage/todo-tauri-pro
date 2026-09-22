import { onScopeDispose, ref, type Ref } from "vue";
import { flip } from "./useFlip";

export interface PointerSortOptions {
  /** 列表容器，用于 FLIP 测量与边缘自动滚动 */
  listEl: Ref<HTMLElement | null>;
  /** 列表项选择器，需与 :key 渲染出的元素一致 */
  itemSelector: string;
  /** 超过该位移才判定为拖拽，避免与点击选中冲突 */
  distance?: number;
  /**
   * 仅该选择器命中的区域可发起拖拽。不传则整行可拖；
   * 步骤行内部几乎被输入框占满，需显式给一个拖拽手柄。
   */
  handleSelector?: string;
  /** 释放时提交换位：from 为拖拽项下标，to 为"移除拖拽项后数组"的插入下标 */
  onDrop: (from: number, to: number) => void;
}

/** 在这些元素上按下不启动拖拽，保证输入框、勾选框、按钮可正常交互 */
const SKIP_SELECTOR = "input, textarea, select, button, a, label, [data-no-drag]";
/** 靠近容器上下边缘该像素内触发自动滚动 */
const EDGE = 28;
const AUTO_SCROLL_STEP = 8;

/**
 * 基于 Pointer Events 的列表拖拽排序。
 *
 * 不使用 HTML5 拖拽 API：WebView2 对 dragstart/dragover/drop 链路支持不完整，
 * 必须补齐 dataTransfer 与每个事件的 preventDefault 才可能生效，且无法自定义跟手视觉。
 * 交互沿用「拖动过程只显示插入位置提示，释放时才真正换位 + FLIP 动画」的约定。
 */
export function usePointerSort({
  listEl,
  itemSelector,
  distance = 4,
  handleSelector,
  onDrop,
}: PointerSortOptions) {
  /** 正在拖拽的项下标 */
  const dragIndex = ref<number | null>(null);
  /** 需要显示"插到其前"提示线的项下标 */
  const dropIndex = ref<number | null>(null);
  /** 是否提示插到列表末尾 */
  const dropAtEnd = ref(false);

  let anchor = -1;
  let target = 0;
  let items: HTMLElement[] = [];
  let startY = 0;
  let lastY = 0;
  let pointerId = -1;
  let raf = 0;
  let dragging = false;

  /** 移除拖拽项后的其余元素，下标即"换位后数组"的下标 */
  function rest() {
    return items.map((el, index) => ({ el, index })).filter((x) => x.index !== anchor);
  }

  /** 按指针 Y 解析插入位置：越过某项垂直中点即排到其后 */
  function resolve(clientY: number) {
    const others = rest();
    if (others.length === 0) return;
    let slot = -1;
    for (let k = 0; k < others.length; k++) {
      const rect = others[k].el.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        slot = k;
        break;
      }
    }
    if (slot === -1) {
      // 指针已在最后一项中点之下：插到末尾（插入下标即其余项数量）
      target = others.length;
      dropIndex.value = null;
      dropAtEnd.value = true;
    } else {
      target = slot;
      dropIndex.value = others[slot].index;
      dropAtEnd.value = false;
    }
  }

  /** 拖到容器上下边缘时自动滚动，长列表无需松手再重来 */
  function autoScroll() {
    const list = listEl.value;
    if (!list || list.scrollHeight <= list.clientHeight) return;
    const rect = list.getBoundingClientRect();
    let dy = 0;
    if (lastY < rect.top + EDGE) dy = -AUTO_SCROLL_STEP;
    else if (lastY > rect.bottom - EDGE) dy = AUTO_SCROLL_STEP;
    if (dy === 0) return;
    const before = list.scrollTop;
    list.scrollTop = before + dy;
    // 内容滚动后指针未动，需要用新位置重算槽位
    if (list.scrollTop !== before) resolve(lastY);
  }

  function tick() {
    if (!dragging) return;
    resolve(lastY);
    autoScroll();
    raf = requestAnimationFrame(tick);
  }

  function reset() {
    dragging = false;
    pointerId = -1;
    anchor = -1;
    items = [];
    dragIndex.value = null;
    dropIndex.value = null;
    dropAtEnd.value = false;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    document.body.classList.remove("is-sorting");
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    if (!dragging) {
      // 只响应纵向位移，横向抖动 / 斜向点击不进入拖拽（排序仅在纵轴有意义）
      if (Math.abs(ev.clientY - startY) < distance) return;
      dragging = true;
      dragIndex.value = anchor;
      document.body.classList.add("is-sorting");
      document.getSelection()?.removeAllRanges();
      raf = requestAnimationFrame(tick);
    }
    lastY = ev.clientY;
  }

  function onPointerUp(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    const shouldCommit = dragging;
    const from = anchor;
    const to = target;
    reset();
    if (!shouldCommit) return;
    // 先清掉拖拽态 class，再换位并播放 FLIP，避免 class 残留在错误行上
    flip(listEl.value, itemSelector, () => onDrop(from, to));
  }

  /** 绑定到列表项的 @pointerdown，index 为该项在当前可见列表中的下标 */
  function onPointerDown(ev: PointerEvent, index: number) {
    // 触屏下拖拽会和页面滚动抢手势，这里只响应鼠标与触控笔
    if (ev.pointerType === "touch" || ev.button !== 0) return;
    const el = ev.target as HTMLElement | null;
    if (el?.closest?.(SKIP_SELECTOR)) return;
    if (handleSelector && !el?.closest?.(handleSelector)) return;
    const list = listEl.value;
    if (!list) return;
    items = Array.from(list.querySelectorAll<HTMLElement>(itemSelector));
    if (items.length < 2) return;

    anchor = index;
    target = index;
    startY = ev.clientY;
    lastY = ev.clientY;
    pointerId = ev.pointerId;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  onScopeDispose(reset);

  return { dragIndex, dropIndex, dropAtEnd, onPointerDown };
}
