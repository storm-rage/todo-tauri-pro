import { nextTick } from "vue";

const FLIP_TRANSITION = "transform 0.24s cubic-bezier(0.2, 0.6, 0.35, 1)";

/**
 * FLIP 动画：先换位，再让列表内各元素从旧位置平滑移动到新位置。
 * 依赖列表项使用稳定的 :key（Vue 复用同一批 DOM 元素），否则 First 阶段的位置无法对应。
 * @param list 列表容器
 * @param itemSelector 列表项选择器
 * @param mutate 数据变更（同步）
 * @param done 全部动画结束后回调
 */
export function flip(
  list: HTMLElement | null,
  itemSelector: string,
  mutate: () => void,
  done?: () => void,
) {
  if (!list) {
    mutate();
    done?.();
    return;
  }

  const els = Array.from(list.querySelectorAll<HTMLElement>(itemSelector));
  // First：记录换位前各元素位置
  const firstRects = new Map(els.map((el) => [el, el.getBoundingClientRect()]));

  mutate();

  nextTick(() => {
    const newEls = Array.from(list.querySelectorAll<HTMLElement>(itemSelector));
    const animated: HTMLElement[] = [];
    let pending = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      // transitionend 可能因元素被移除 / display 变化而不触发，统一兜底清理内联样式
      animated.forEach((el) => {
        el.style.transition = "";
        el.style.transform = "";
      });
      done?.();
    };

    newEls.forEach((el) => {
      const first = firstRects.get(el);
      if (!first) return;
      const last = el.getBoundingClientRect();
      const dy = first.top - last.top;
      if (Math.abs(dy) < 1) return;
      // Invert：必须先用 transition:none 瞬移回视觉原位。
      // 列表项自带 transition: all .15s，不关掉的话设定 transform 后强制回流拿到的仍是旧值，动画会“原地跳位”。
      el.style.transition = "none";
      el.style.transform = `translateY(${dy}px)`;
      void el.offsetWidth;
      // Play：恢复过渡并清掉 transform，让其平滑移向新位置
      el.style.transition = FLIP_TRANSITION;
      el.style.transform = "";
      animated.push(el);
      pending++;
      const clean = (ev: TransitionEvent) => {
        if (ev.propertyName !== "transform") return;
        el.style.transition = "";
        el.removeEventListener("transitionend", clean);
        if (--pending === 0) finish();
      };
      el.addEventListener("transitionend", clean);
    });

    // 兜底一次，避免 transitionend 丢失导致 done 永不回调
    if (pending > 0) setTimeout(finish, 350);
    else finish();
  });
}
