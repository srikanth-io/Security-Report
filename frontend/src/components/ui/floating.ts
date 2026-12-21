import * as React from 'react';
import { pageZoom } from '../../lib/page-zoom';

// Positions a floating list (dropdown, calendar) under or above its anchor with
// position: fixed, so it is never clipped by a scrolling dialog or card. It
// opens upward when there is not enough room below. Used with a portal.

export const FLOATING_ATTR = 'data-floating-list';

export function useFloating(anchor: React.RefObject<HTMLElement | null>, open: boolean, height: number) {
  const [style, setStyle] = React.useState<React.CSSProperties>({});

  React.useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const el = anchor.current;
      if (!el) return;
      // The rect and the window size are unzoomed pixels; the list is laid out
      // inside the zoomed page (globals.css --app-zoom), so convert to its CSS px.
      const z = pageZoom();
      const b = el.getBoundingClientRect();
      const r = { left: b.left / z, top: b.top / z, bottom: b.bottom / z, width: b.width / z };
      const viewH = window.innerHeight / z;
      const spaceBelow = viewH - r.bottom;
      // Above only when the screen cannot fit the list below, even after scrolling.
      const up = spaceBelow < height + 12 && r.top > spaceBelow;
      // Never scroll the page on open: shorten the list to the space that is available.
      setStyle({
        position: 'fixed',
        left: r.left,
        width: r.width,
        zIndex: 80,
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
