/**
 * Click feedback: a soft ripple spreads through a button, tab or menu row from
 * the point it was pressed (motion.css, `[data-press]`). One document-level
 * controller; it paints the control's own background, so no element is added
 * and nothing moves. Off under prefers-reduced-motion.
 */
const TARGET = 'button, [role="button"], [role="tab"], [role="menuitem"], [role="menuitemcheckbox"], [role="option"], a[data-reveal], a.surface';

export function installPress() {
  const w = window as { __press?: boolean };
  if (w.__press) return;
  w.__press = true;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const running = new WeakMap<HTMLElement, Animation>();
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (reduce.matches || e.button !== 0) return;
      const el = (e.target as Element | null)?.closest<HTMLElement>(TARGET);
      if (!el || el.matches(':disabled, [aria-disabled="true"], [role="switch"], [role="radio"]')) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      el.style.setProperty('--pr-x', `${x.toFixed(0)}px`);
      el.style.setProperty('--pr-y', `${y.toFixed(0)}px`);
      // Far enough to cross the whole control from where it was pressed.
      el.style.setProperty('--pr-r', `${Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)).toFixed(0)}px`);
      running.get(el)?.cancel();
      el.setAttribute('data-press', '');
      const a = el.animate([{ '--pr': 0 }, { '--pr': 1 }] as unknown as Keyframe[], { duration: 620, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
      running.set(el, a);
      a.onfinish = () => el.removeAttribute('data-press');
    },
    { passive: true },
  );
}
