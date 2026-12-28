import * as React from 'react';
import { cn } from '../../lib/utils';

/**
 * The name of an icon control, shown when the control is hovered or keyboard
 * focused. It opens OVER the content around the control, the way a table
 * row's actions float over the row: the control keeps its size, nothing next
 * to it moves, re-wraps or collapses (user decision 2026-12-28, replacing the
 * earlier "the control grows and pushes its neighbours" of 2026-12-23).
 *
 * The name opens as a pill that looks like the control itself grew: it
 * inherits the control's background, border, radius and ring, on a solid
 * card-coloured base so the content under it never shows through. The pill
 * grows to the LEFT (the icon slides left, the name opens on its right), or to
 * the right only when the nearest clipping box has no room on the left. Put `REVEAL_GROUP`
 * and `data-reveal` on the control (the hover target) and this inside it as
 * a direct child, after the icon. `below` opens it under a wide control (an
 * image) instead.
 *
 * Text longer than 16rem scrolls slowly to its end and back while open, with
 * a fade at the edge it runs past instead of an ellipsis (motion.css
 * `rv-marquee`). With reduced motion it ends in an ellipsis.
 *
 * Open state is `data-rv-open` on the control, set by one document-level
 * controller below, not CSS :hover, so only real pointer movement opens or
 * closes it.
 *
 * The control's accessible name stays on its `aria-label`; this text is
 * visual only.
 */
export const REVEAL_GROUP = 'group/rv';

/** Fired on document whenever a control opens or closes (Masonry waits for it). */
export const REVEAL_EVENT = 'rv-change';

/** The nearest card (`.surface`), ancestor that clips its overflow sideways, or one marked `data-rv-bounds` (a
 *  row whose neighbours must stay uncovered, like the navbar), or null for the window. */
function clipBox(el: HTMLElement): DOMRect | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowX;
    if (o !== 'visible' || p.hasAttribute('data-rv-bounds') || p.classList.contains('surface')) return p.getBoundingClientRect();
  }
  return null;
}

/**
 * Sizes and direction the pill needs, read once when the control opens.
 * False when the control shows no name at this size (its pill is hidden, e.g.
 * a navbar link whose label is already visible): then it does not open at
 * all, so nothing in it moves.
 */
function prepare(el: HTMLElement): boolean {
  const pill = el.querySelector<HTMLElement>(':scope > [data-rv-pill="face"], :scope > [data-rv-pill="below"]');
  if (!pill || !pill.getClientRects().length) return false;
  if (pill.dataset.rvPill === 'below') return true;
  const r = el.getBoundingClientRect();
  const box = clipBox(el);
  const left = box ? box.left : 0;
  const right = box ? box.right : document.documentElement.clientWidth;
  // The name is always on the right of the icon (user decision 2026-12-28).
  // The pill grows LEFT (user decision 2026-12-28): the icon slides left with
  // the pill's edge and the name opens where the icon was. Only when that
  // would leave the clipping box (a dialog, a scrolling row, the window) and
  // the right side has more room does it grow right instead.
  const text = pill.querySelector<HTMLElement>('[data-rv-box]');
  const tw = (text?.offsetWidth ?? 0) + 10;
  const need = tw + 10; // the name, its gap and the pill's end padding
  const fitsLeft = r.left - need >= left;
  el.dataset.rvDir = fitsLeft || r.left - left >= right - r.right ? 'left' : 'right';
  el.style.setProperty('--rv-tw', `${tw}px`);
  el.style.setProperty('--rv-w', `${el.offsetWidth}px`);
  el.style.setProperty('--rv-bw', getComputedStyle(el).borderLeftWidth || '0px');
  return true;
}

let open: HTMLElement | null = null;
function setOpen(el: HTMLElement | null) {
  if (el && !prepare(el)) el = null;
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
      // Still over the open control: keep it. The pill itself does not count
      // (pointer-events: none), so moving onto covered content closes it.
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
  // A scrolled page moves the control: close rather than float elsewhere.
  document.addEventListener('scroll', () => { if (open && !open.matches(':focus-visible')) setOpen(null); }, { passive: true, capture: true });
}
install();

/**
 * Kept for the rows that used to reserve room for a growing name. Names now
 * open over the content, so nothing needs reserving: this is a plain ref.
 */
export function useRevealReserve<T extends HTMLElement>() {
  const [, setRow] = React.useState<T | null>(null);
  return setRow;
}

/** A row of actions beside text (a card or page title, an alert, a list row). */
export function RevealReserve({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div data-rv-reserve="" className={cn('flex min-w-0 items-center justify-end', className)} {...props} />;
}

/** Scroll speed of overflowing text, in px per second. */
const SPEED = 45;

/** Measures how far the text runs past its box: sets the scroll distance and time. */
function useOverflow(children: React.ReactNode) {
  const box = React.useRef<HTMLSpanElement>(null);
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
  return box;
}

/** One layer of the side pill: the solid base, or the face that copies the control. */
function SidePill({
  base,
  children,
  className,
  textClassName,
  boxRef,
}: {
  base?: boolean;
  children: React.ReactNode;
  className?: string;
  textClassName?: string;
  boxRef?: React.Ref<HTMLSpanElement>;
}) {
  return (
    <span
      aria-hidden="true"
      data-reveal-text=""
      data-rv-pill={base ? 'base' : 'face'}
      className={cn(
        'pointer-events-none absolute flex w-max items-center rounded-[inherit] opacity-0 transition-opacity duration-150 group-data-[rv-open]/rv:opacity-100 motion-reduce:transition-none',
        base ? 'bg-card [border-color:transparent] [border-style:solid] [border-width:inherit]' : '[background:inherit] [border:inherit] [box-shadow:inherit]',
        className,
      )}
    >
      {/* The track opens (grid 0fr → 1fr) and clips, so the text keeps its
          full size the whole time and never re-wraps mid-animation. */}
      <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] group-data-[rv-open]/rv:grid-cols-[1fr] motion-reduce:transition-none">
        <span className="min-w-0 overflow-hidden">
          <span data-rv-box="" className={cn('block w-max max-w-[16rem] whitespace-nowrap', base && 'invisible', textClassName)}>
            <span ref={boxRef} className="block overflow-hidden text-ellipsis whitespace-nowrap">
              <span data-rv-run="">{children}</span>
            </span>
          </span>
        </span>
      </span>
      {/* Where the control itself sits: its icon shows through here. */}
      <span data-rv-spacer="" className="shrink-0" />
    </span>
  );
}

export function RevealText({
  children,
  className,
  textClassName,
  direction = 'side',
}: {
  children: React.ReactNode;
  className?: string;
  /** Classes for the text itself, e.g. its weight. */
  textClassName?: string;
  direction?: 'side' | 'below';
}) {
  const box = useOverflow(children);

  if (direction === 'below') {
    return (
      <span
        aria-hidden="true"
        data-reveal-text=""
        data-rv-pill="below"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-full z-30 mt-1 grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-200 group-data-[rv-open]/rv:grid-rows-[1fr] group-data-[rv-open]/rv:opacity-100 motion-reduce:transition-none',
          className,
        )}
      >
        <span className="min-h-0 overflow-hidden">
          <span data-rv-box="" className={cn('block rounded-lg border border-border bg-card px-2.5 py-1.5 text-left text-xs font-medium text-muted-foreground shadow-sm', textClassName)}>
            <span ref={box} className="block overflow-hidden text-ellipsis whitespace-nowrap">
              <span data-rv-run="">{children}</span>
            </span>
          </span>
        </span>
      </span>
    );
  }

  return (
    <>
      <SidePill base className={className} textClassName={textClassName}>{children}</SidePill>
      <SidePill className={className} textClassName={textClassName} boxRef={box}>{children}</SidePill>
    </>
  );
}
