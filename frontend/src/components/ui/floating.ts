import * as React from 'react';

// Positions a floating list (dropdown, calendar) under or above its anchor with
// position: fixed, so it is never clipped by a scrolling dialog or card. It
// opens upward when there is not enough room below. Used with a portal.

export const FLOATING_ATTR = 'data-floating-list';

// Before it is placed the list must already be out of the page flow: at the end
// of <body> it would make the page longer, and the browser would scroll to it.
const UNPLACED: React.CSSProperties = { position: 'fixed', top: 0, left: 0, visibility: 'hidden' };

export function useFloating(anchor: React.RefObject<HTMLElement | null>, open: boolean, height: number) {
  const [style, setStyle] = React.useState<React.CSSProperties>(UNPLACED);

  React.useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const el = anchor.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const viewH = window.innerHeight;
      const spaceBelow = viewH - r.bottom;
      // Above only when the screen cannot fit the list below, even after scrolling.
      const up = spaceBelow < height + 12 && r.top > spaceBelow;
      // Never scroll the page on open: shorten the list to the space that is available.
      setStyle({
        position: 'fixed',
        left: r.left,
        width: r.width,
        zIndex: 80,
        // An open modal dialog turns the pointer off for the rest of the page, this list included.
        pointerEvents: 'auto',
        ...(up
          ? { bottom: viewH - r.top + 6, maxHeight: Math.max(120, r.top - 12) }
          : { top: r.bottom + 6, maxHeight: Math.max(120, spaceBelow - 12) }),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchor, height]);

  return style;
}
