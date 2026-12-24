import * as React from 'react';

/**
 * Radix menus and popovers open below their trigger (user decision
 * 2026-12-23). Radix flips a layer above when the room below is too small, so
 * on open this first scrolls the trigger up just enough for the layer to fit
 * under it (never above the navbar); Radix then places it below. It still
 * flips when even that leaves too little room (a very small screen).
 */
const TOP_GAP = 72; // stay clear of the sticky navbar

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Scrolls the trigger up so `need` px fit below it; true when it scrolled. */
export function makeRoomBelow(trigger: HTMLElement, need: number): boolean {
  const r = trigger.getBoundingClientRect();
  const below = window.innerHeight - r.bottom;
  if (below >= need) return false;
  const shift = Math.min(need - below, Math.max(0, r.top - TOP_GAP));
  if (shift <= 0) return false;
  const box = scrollParent(trigger);
  if (box) box.scrollBy({ top: shift, behavior: 'instant' });
  else window.scrollBy({ top: shift, behavior: 'instant' });
  return true;
}

/**
 * A menu opens on pointer-down. When the page then scrolls, the pointer is
 * over a menu item at the moment the button is released, and the release
 * would choose that item: swallow that one release.
 */
function ignoreNextRelease() {
  const stop = (e: Event) => e.stopPropagation();
  window.addEventListener('pointerup', stop, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener('pointerup', stop, { capture: true }), 800);
}

export function useOpenBelow<T extends HTMLElement>(forwarded: React.ForwardedRef<T>) {
  return React.useCallback(
    (el: T | null) => {
      if (typeof forwarded === 'function') forwarded(el);
      else if (forwarded) forwarded.current = el;
      if (!el?.id) return;
      const trigger = document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(el.id)}"]`);
      if (trigger && makeRoomBelow(trigger, el.scrollHeight + 18)) ignoreNextRelease();
    },
    [forwarded],
  );
}
