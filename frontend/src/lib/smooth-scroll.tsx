import * as React from 'react';
import Lenis from 'lenis';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Smooth page scrolling (user request 2026-12-28). Wheel steps glide to their
 * target instead of jumping; there is no elastic overscroll (user decision
 * 2026-12-22 stands). Touch, keyboard and scrollbar dragging stay native, and
 * so do scrolling areas inside the page (sheets, lists, wide tables).
 * Off under prefers-reduced-motion.
 */
export function SmoothScroll() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const lenis = React.useRef<Lenis | null>(null);

  React.useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = () => {
      lenis.current?.destroy();
      lenis.current = null;
      if (reduce.matches) return;
      lenis.current = new Lenis({
        autoRaf: true,
        lerp: 0.13,
        // The document is as tall as the window and its content overflows it,
        // so the scroll length has to be read live.
        naiveDimensions: true,
        allowNestedScroll: true,
        // An open dialog or sheet locks the page (Radix marks the body).
        prevent: () => document.body.hasAttribute('data-scroll-locked'),
      });
    };
    start();
    reduce.addEventListener('change', start);
    return () => {
      reduce.removeEventListener('change', start);
      lenis.current?.destroy();
      lenis.current = null;
    };
  }, []);

  // A new page starts at its top; Back and Forward keep the browser's place.
  React.useLayoutEffect(() => {
    if (type === 'POP') return;
    if (lenis.current) lenis.current.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);
  }, [pathname, type]);

  return null;
}
