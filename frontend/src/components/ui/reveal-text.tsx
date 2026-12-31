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
 * inherits the control's border and radius, on a solid base, and the text under
 * it fades out towards it, there and nowhere else, never a blur (user decision
 * 2026-12-29). The pill
 * grows to the LEFT (the icon slides left, the name opens on its right), or to
 * the right only when the nearest clipping box has no room on the left. Put `REVEAL_GROUP`
 * and `data-reveal` on the control (the hover target) and this inside it as
 * a direct child, after the icon. `below` opens it under a wide control (an
 * image) instead.
 *
 * Text longer than 20rem scrolls slowly to its end and back while open, with
 * a fade at the edge it runs past instead of an ellipsis (motion.css
 * `rv-marquee`). With reduced motion it ends in an ellipsis.
 *
 * One number drives the whole opening: `--rv-p` runs 0 → 1
 * (globals.css), and the pill's width, the icon's slide and the text's fade are
 * computed from it. They used to be three animations on different clocks,
 * which made the icon and the pill's edge drift apart (user report 2026-12-28).
 *
 * Open state is `data-rv-open` on the control, set by one document-level
 * controller below, not CSS :hover, so only real pointer movement opens or
 * closes it.
 *
 * The whole open pill is clickable, a click closes it, and a disabled control
 * never opens (user decisions 2026-12-30).
 *
 * The control's accessible name stays on its `aria-label`; this text is
 * visual only.
 */
export const REVEAL_GROUP = 'group/rv';

/** Fired on document whenever a control opens or closes (Masonry waits for it). */
export const REVEAL_EVENT = 'rv-change';

/** Where a name may go: inside the window, every ancestor that clips, and the nearest card (`.surface`)
 *  or element marked `data-rv-bounds` (a row whose neighbours must stay uncovered, like the navbar). */
function room(el: HTMLElement) {
  const box = { left: 6, right: document.documentElement.clientWidth - 6, bottom: window.innerHeight - 6 };
  let soft = false; // only the nearest card bounds the name; everything that clips does
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    const clips = s.overflowX !== 'visible';
    if (!clips && (soft || !(p.hasAttribute('data-rv-bounds') || p.classList.contains('surface')))) continue;
    soft = true;
    const r = p.getBoundingClientRect();
    box.left = Math.max(box.left, r.left);
    box.right = Math.min(box.right, r.right);
    if (clips) box.bottom = Math.min(box.bottom, r.bottom);
    if (s.position === 'fixed') break;
  }
  return box;
}

/** The fill the control stands on: the covered text fades into it. */
function ground(el: HTMLElement): string {
  for (let p = el.parentElement; p; p = p.parentElement) {
    // On a picture there is no one colour to fade into: the pill stands alone.
    if (p.hasAttribute('data-rv-picture')) return 'transparent';
    // Named by token where possible: a fill still easing (hover, theme switch)
    // would be read half-way.
    if (p.matches('.tile:not(.surface):hover, .stack-table tbody tr:hover')) return 'rgb(var(--tint))';
    if (p.matches('.surface, .tile, .floating, .stack-table, .bg-card')) return 'rgb(var(--card))';
    if (p.matches('.bg-muted')) return 'rgb(var(--muted))';
    const c = getComputedStyle(p).backgroundColor;
    const alpha = (c.match(/[\d.]+/g) ?? [])[3];
    if (alpha === undefined || Number(alpha) === 1) return c;
  }
  return 'rgb(var(--bg))';
}

/**
 * Sizes and direction the pill needs, read once when the control opens.
 * False when the control shows no name at this size (its pill is hidden, e.g.
 * a navbar link whose label is already visible): then it does not open at
 * all, so nothing in it moves.
 */
function prepare(el: HTMLElement): boolean {
  // A disabled control stays a plain icon (user decision 2026-12-30).
  if (el.matches(DISABLED)) return false;
  const pill = el.querySelector<HTMLElement>(':scope > [data-rv-pill="face"], :scope > [data-rv-pill="below"]');
  if (!pill || !pill.getClientRects().length) return false;
  const r = el.getBoundingClientRect();
  const { left, right, bottom } = room(el);
  if (pill.dataset.rvPill === 'below') {
    // As wide as its text, centred under the picture and kept inside the box;
    // above it when there is no room underneath.
    el.style.setProperty('--rv-max', `${Math.max(80, Math.min(320, right - left - 8)).toFixed(0)}px`);
    const w = pill.offsetWidth;
    const x = Math.max(left + 4, Math.min(right - 4 - w, r.left + (r.width - w) / 2));
    el.style.setProperty('--rv-x', `${(x - r.left).toFixed(1)}px`);
    el.dataset.rvSide = r.bottom + pill.offsetHeight + 4 > bottom && r.top > pill.offsetHeight + 4 ? 'above' : 'below';
    return true;
  }
  // The name takes the side with room and never more than that side has; a
  // longer one scrolls inside it.
  const most = Math.max(r.left - left, right - r.right) - 20;
  el.style.setProperty('--rv-max', `${Math.max(48, Math.min(320, most)).toFixed(0)}px`);
  // The name is always on the right of the icon (user decision 2026-12-28).
  // The pill grows LEFT (user decision 2026-12-28): the icon slides left with
  // the pill's edge and the name opens where the icon was. Only when that
  // would leave the clipping box (a dialog, a scrolling row, the window) and
  // the right side has more room does it grow right instead.
  const text = pill.querySelector<HTMLElement>('[data-rv-box]');
  const tw = (text?.offsetWidth ?? 0) + 6; // 12px end padding, less the 6px the name moves into the icon's own margin
  const need = tw + 4;
  const fitsLeft = r.left - need >= left;
  el.dataset.rvDir = fitsLeft || r.left - left >= right - r.right ? 'left' : 'right';
  el.style.setProperty('--rv-tw', `${tw}px`);
  el.style.setProperty('--rv-w', `${el.offsetWidth}px`);
  el.style.setProperty('--rv-ground', ground(el));
  el.style.setProperty('--rv-bw', getComputedStyle(el).borderLeftWidth || '0px');
  return true;
}

const DISABLED = ':disabled, [aria-disabled="true"]';

/** The closing time in globals.css. */
const CLOSE_MS = 430;
/** While the page glides, controls pass under a still pointer: wait for it to settle. */
const SETTLE_MS = 110;
let scrolledAt = -SETTLE_MS;
let settle = 0;
const pointer = { x: -1, y: -1 };

let open: HTMLElement | null = null;
/** The control just clicked: its name stays closed until the pointer leaves it, so it does not cover its neighbours. */
let clicked: HTMLElement | null = null;
function setOpen(el: HTMLElement | null) {
  if (el && !prepare(el)) el = null;
  if (el === open) return;
  if (open) {
    // Stays above its neighbours until it has closed: dropping behind them at
    // once cut the closing name in half.
    const was = open;
    was.removeAttribute('data-rv-open');
    was.setAttribute('data-rv-closing', '');
    window.setTimeout(() => was.removeAttribute('data-rv-closing'), CLOSE_MS);
  }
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
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      // Browsers send a move without movement after a layout shift: ignore it.
      if (!e.movementX && !e.movementY) return;
      // The open name is part of its control: it takes the pointer and the
      // click, so moving onto it keeps it open (user decision 2026-12-30).
      const hit = document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element | null);
      const target = hit?.closest<HTMLElement>('[data-reveal]') ?? null;
      if (target !== clicked) clicked = null;
      else if (clicked) return;
      if (open?.matches(DISABLED)) return setOpen(null);
      if (target === open) return;
      if (target && performance.now() - scrolledAt < SETTLE_MS) return;
      // Still over the open control: keep it.
      if (open && open.isConnected && inside(open, e.clientX, e.clientY)) return;
      setOpen(target);
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    pointer.x = -1;
    setOpen(null);
  });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') setOpen(null);
  });
  document.addEventListener(
    'click',
    (e) => {
      if (!open || !e.detail || !open.contains(e.target as Node)) return; // detail 0: pressed with the keyboard
      clicked = open;
      setOpen(null);
    },
    { capture: true },
  );
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement;
    if (el.matches?.('[data-reveal]:focus-visible')) setOpen(el);
    else if (open && !open.matches(':hover')) setOpen(null);
  });
  document.addEventListener('focusout', (e) => {
    if (open && e.target === open && !open.matches(':hover')) setOpen(null);
  });
  // A scrolled page moves the control: close rather than float elsewhere.
  // Once it rests, the control now under the pointer opens. Text fields and
  // lists that scroll on their own, away from the control, do not count.
  document.addEventListener(
    'scroll',
    (e) => {
      const moved = e.target as Node;
      if (open && !moved.contains(open)) return;
      scrolledAt = performance.now();
      if (open && !open.matches(':focus-visible')) setOpen(null);
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        if (open || pointer.x < 0) return;
        setOpen(document.elementFromPoint(pointer.x, pointer.y)?.closest<HTMLElement>('[data-reveal]') ?? null);
      }, SETTLE_MS);
    },
    { passive: true, capture: true },
  );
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

/** One layer of the side pill: the solid base and its fade, or the face with the border and the name. */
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
        'pointer-events-none absolute flex w-max items-center rounded-[inherit]',
        base ? '[border-color:transparent] [border-style:solid] [border-width:inherit]' : '[border:inherit]',
        className,
      )}
    >
      {/* The track opens and clips, so the text keeps its full size the whole
          time and never re-wraps mid-animation. Its width, the icon's slide
          and the fades all follow one number, --rv-p (globals.css). */}
      <span data-rv-track="" className="block min-w-0 overflow-hidden">
        <span data-rv-box="" className={cn('block w-max max-w-[var(--rv-max,20rem)] whitespace-nowrap text-[13px] font-medium leading-5 tracking-normal', base && 'invisible', textClassName)}>
          <span ref={boxRef} className="block overflow-hidden text-ellipsis whitespace-nowrap">
            <span data-rv-run="">{children}</span>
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
          'pointer-events-none absolute left-[var(--rv-x,0px)] z-30 w-max max-w-[var(--rv-max,20rem)]',
          className,
        )}
      >
        <span className="block">
          <span data-rv-box="" className={cn('block floating rounded-lg bg-card px-2.5 py-1.5 text-left text-[13px] font-medium leading-5 text-foreground shadow-pop', textClassName)}>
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
