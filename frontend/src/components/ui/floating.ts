import * as React from 'react';
import { makeRoomBelow } from './open-below';

// Positions a floating list (dropdown, calendar) under its anchor with
// position: fixed, so it is never clipped by a scrolling dialog or card. It
// always opens below the field, never above (user decision 2026-12-23): when
// there is too little room below, the field is first scrolled up just enough.
// Only a field that ends the page (the rows-per-page select under a table) may
// open upwards: there is nothing below to scroll to. Used with a portal.

export const FLOATING_ATTR = 'data-floating-list';

// Before it is placed the list must already be out of the page flow: at the end
// of <body> it would make the page longer, and the browser would scroll to it.
const UNPLACED: React.CSSProperties = { position: 'fixed', top: 0, left: 0, visibility: 'hidden' };

export function useFloating(anchor: React.RefObject<HTMLElement | null>, open: boolean, height: number, mayOpenUp = false) {
  const [style, setStyle] = React.useState<React.CSSProperties>(UNPLACED);

  React.useLayoutEffect(() => {
    if (!open) return;
    // Room the list needs below the field before the field is scrolled up.
    const want = height + 12;
    const box = anchor.current?.getBoundingClientRect();
    const up = mayOpenUp && !!box && window.innerHeight - box.bottom < want && box.top >= want;
    if (anchor.current && !up) makeRoomBelow(anchor.current, want);
    const place = () => {
      const el = anchor.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const viewH = window.innerHeight;
      const spaceBelow = viewH - r.bottom;
      setStyle({
        position: 'fixed',
        left: r.left,
        // At least as wide as the field; wider when an option needs it (a narrow
        // country-code field), up to the screen edge.
        minWidth: r.width,
        maxWidth: Math.max(r.width, Math.min(420, window.innerWidth - r.left - 12)),
        zIndex: 80,
        // An open modal dialog turns the pointer off for the rest of the page, this list included.
        pointerEvents: 'auto',
        ...(up
          ? { bottom: viewH - r.top + 6, maxHeight: r.top - 12, transformOrigin: 'bottom' }
          : // The list shortens to the room left and scrolls inside.
            { top: r.bottom + 6, maxHeight: Math.max(120, spaceBelow - 12) }),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchor, height, mayOpenUp]);

  return style;
}
