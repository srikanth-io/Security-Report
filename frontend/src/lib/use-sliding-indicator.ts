import { useLayoutEffect, useState } from 'react';

/**
 * One highlight that glides to the active item of a row or column (tabs, the
 * main menu) instead of one per item that blinks on and off. Returns a ref for
 * the container; put `<span data-slide="" aria-hidden />` inside it. The
 * highlight follows the item matching `active` and is placed without motion
 * the first time and when the layout changes size.
 */
export function useSlidingIndicator<T extends HTMLElement>(active: string) {
  const [root, setRoot] = useState<T | null>(null);
  useLayoutEffect(() => {
    if (!root) return;
    const bar = root.querySelector<HTMLElement>(':scope > [data-slide]');
    if (!bar) return;
    let item: HTMLElement | null = null;
    const place = () => {
      const next = root.querySelector<HTMLElement>(active);
      if (!next || !next.offsetWidth) {
        bar.style.opacity = '0';
        item = null;
        return;
      }
      const jump = !item || item === next;
      item = next;
      if (jump) bar.style.transition = 'none';
      bar.style.opacity = '1';
      bar.style.width = `${next.offsetWidth}px`;
      bar.style.height = `${next.offsetHeight}px`;
      bar.style.transform = `translate(${next.offsetLeft}px, ${next.offsetTop}px)`;
      if (jump) {
        void bar.offsetWidth;
        bar.style.transition = '';
      }
    };
    place();
    const mo = new MutationObserver(place);
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state', 'aria-current'] });
    const ro = new ResizeObserver(place);
    ro.observe(root);
    // Item widths change once the web fonts are in.
    void document.fonts?.ready.then(place);
    return () => {
      mo.disconnect();
      ro.disconnect();
    };
  }, [root, active]);
  return setRoot;
}
