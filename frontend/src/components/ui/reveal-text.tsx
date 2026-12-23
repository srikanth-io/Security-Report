import * as React from 'react';
import { cn } from '../../lib/utils';

/**
 * Text that opens beside an icon when its control is hovered or keyboard
 * focused (user decision 2026-12-23). The control grows in the layout, so the
 * elements next to it move aside: nothing is covered. Put `REVEAL_GROUP` and
 * `data-reveal` on the control (the hover target) and this span inside it,
 * after the icon. `below` opens it under a wide control (an image) instead,
 * pushing what follows down.
 *
 * Text longer than the room (16rem beside an icon, the control's width
 * below it) ends in an ellipsis; while the control is hovered it scrolls
 * slowly to its end and back (motion.css `rv-marquee`), and with reduced
 * motion it keeps the ellipsis (user decision 2026-12-23).
 *
 * Open state is `data-rv-open` on the control, set by one document-level
 * controller below, not CSS :hover. A control that grows moves its
 * neighbours, and the row can wrap or a card can change height; with :hover
 * that moved the control from under a still pointer, it closed, moved back,
 * opened again and flickered. Here only real pointer movement opens or closes
 * it, so a layout shift never does.
 *
 * The control's accessible name stays on its `aria-label`; this text is
 * visual only.
 */
export const REVEAL_GROUP = 'group/rv';

/** Fired on document whenever a control opens or closes (Masonry waits for it). */
export const REVEAL_EVENT = 'rv-change';

let open: HTMLElement | null = null;
function setOpen(el: HTMLElement | null) {
  if (el === open) return;
  open?.removeAttribute('data-rv-open');
  open = el;
  el?.setAttribute('data-rv-open', '');
  document.dispatchEvent(new Event(REVEAL_EVENT));
}
const inside = (el: Element, x: number, y: number) => {
  const r = el.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
};
function install() {
  if (typeof document === 'undefined' || (window as { __rv?: boolean }).__rv) return;
  (window as { __rv?: boolean }).__rv = true;
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      // Browsers send a move without movement after a layout shift: ignore it.
      if (!e.movementX && !e.movementY) return;
      // Hit-tested, not e.target: a disabled button still names itself (it says
      // what it would do), and browsers may not send it pointer events.
      const hit = document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element | null);
      const target = hit?.closest<HTMLElement>('[data-reveal]') ?? null;
      if (target === open) return;
      // Still over the open control (it may have moved): keep it.
      if (open && open.isConnected && inside(open, e.clientX, e.clientY)) return;
      setOpen(target);
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => setOpen(null));
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') setOpen(null);
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement;
    if (el.matches?.('[data-reveal]:focus-visible')) setOpen(el);
    else if (open && !open.matches(':hover')) setOpen(null);
  });
  document.addEventListener('focusout', (e) => {
    if (open && e.target === open && !open.matches(':hover')) setOpen(null);
  });
}
install();

const OPEN = {
  side: 'grid-cols-[0fr] transition-[grid-template-columns] group-data-[rv-open]/rv:grid-cols-[1fr] ',
  below: 'grid-rows-[0fr] transition-[grid-template-rows] group-data-[rv-open]/rv:grid-rows-[1fr] ',
};
const TEXT = {
  side: 'w-max max-w-[16rem] -translate-x-1 pl-2 group-data-[rv-open]/rv:translate-x-0',
  below: 'w-full -translate-y-1 pt-1.5 text-left text-xs font-medium text-muted-foreground group-data-[rv-open]/rv:translate-y-0',
};

/** Scroll speed of overflowing text, in px per second. */
const SPEED = 45;

export function RevealText({
  children,
  className,
  textClassName,
  direction = 'side',
}: {
  children: React.ReactNode;
  className?: string;
  /** Classes for the text itself, e.g. its padding (never on the clipping track). */
  textClassName?: string;
  direction?: 'side' | 'below';
}) {
  const box = React.useRef<HTMLSpanElement>(null);

  // How far the text runs past its box: sets the scroll distance and time.
  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const over = el.scrollWidth - el.clientWidth;
      if (over > 1) {
        el.dataset.rvOverflow = '';
        el.style.setProperty('--rv-shift', `${-over}px`);
        el.style.setProperty('--rv-dur', `${Math.max(2.4, (over / SPEED) * 2 + 1.6).toFixed(2)}s`);
      } else {
        delete el.dataset.rvOverflow;
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children]);

  return (
    // The track opens (grid 0fr → 1fr) and clips, so the text keeps its full
    // size the whole time and never re-wraps mid-animation.
    <span
      aria-hidden="true"
      data-reveal-text=""
      className={cn('grid duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none', OPEN[direction], className)}
    >
      <span className="min-h-0 min-w-0 overflow-hidden">
        <span
          ref={box}
          className={cn(
            'block overflow-hidden text-ellipsis whitespace-nowrap opacity-0 transition-[opacity,transform] duration-200 ease-out group-data-[rv-open]/rv:opacity-100 group-data-[rv-open]/rv:delay-75 motion-reduce:transition-none',
            TEXT[direction],
            textClassName,
          )}
        >
          <span data-rv-run="">{children}</span>
        </span>
      </span>
    </span>
  );
}
