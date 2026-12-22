/**
 * Elastic (rubber-band) scrolling for every scrolling list in the app (user
 * decision 2026-12-22). When a scroll area is already at its top/bottom (or
 * left/right) end and the user keeps scrolling — mouse wheel, trackpad or a
 * touch drag — its content is pulled past the edge with resistance and springs
 * back when the input stops.
 *
 * One document-level listener covers every list (cards, sheets, dialogs,
 * dropdowns, the command center, tables, the roadmap board): it finds the
 * nearest scrollable ancestor of the event target. The pull uses the CSS
 * `translate` property on the area's children (`.elastic-pull` in globals.css),
 * which composes with any transform they already have. The page itself and
 * text fields are left alone; reduced motion turns it off.
 */

const MAX_PULL = 72; // px the content can travel past the edge
const RELEASE_MS = 140; // quiet time after the last wheel event before springing back

type Axis = 'x' | 'y';
type Pull = { el: HTMLElement; axis: Axis; offset: number; timer: number };

let active: Pull | null = null;

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function scrollsOn(el: HTMLElement, axis: Axis): boolean {
  const style = getComputedStyle(el);
  const overflow = axis === 'y' ? style.overflowY : style.overflowX;
  if (overflow !== 'auto' && overflow !== 'scroll') return false;
  return axis === 'y' ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1;
}

/** Nearest element (not the page, not a text field) that scrolls on this axis. */
function scrollParent(target: EventTarget | null, axis: Axis): HTMLElement | null {
  let el = target instanceof Element ? (target as HTMLElement) : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.matches('textarea, input, select, [contenteditable="true"], .cm-editor, [data-no-elastic]')) return null;
    if (scrollsOn(el, axis)) return el;
    el = el.parentElement;
  }
  return null;
}

/** Which end the area sits at in the scroll direction, or null when it can still scroll. */
function atEdge(el: HTMLElement, axis: Axis, delta: number): boolean {
  const pos = axis === 'y' ? el.scrollTop : Math.abs(el.scrollLeft);
  const max = axis === 'y' ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
  return delta < 0 ? pos <= 0.5 : pos >= max - 0.5;
}

/** Rubber-band resistance: the further it is pulled, the harder it gets. */
function resist(raw: number): number {
  const sign = Math.sign(raw);
  const d = Math.abs(raw);
  return sign * MAX_PULL * (1 - Math.exp(-d / (MAX_PULL * 1.6)));
}

function apply(p: Pull) {
  const v = `${resist(p.offset).toFixed(2)}px`;
  p.el.classList.add('elastic-pull');
  p.el.classList.remove('elastic-release');
  p.el.style.setProperty('--elastic-x', p.axis === 'x' ? v : '0px');
  p.el.style.setProperty('--elastic-y', p.axis === 'y' ? v : '0px');
}

function release(p: Pull) {
  window.clearTimeout(p.timer);
  const el = p.el;
  el.classList.add('elastic-release');
  el.style.setProperty('--elastic-x', '0px');
  el.style.setProperty('--elastic-y', '0px');
  window.setTimeout(() => {
    if (active?.el === el) return; // pulled again meanwhile
    el.classList.remove('elastic-pull', 'elastic-release');
    el.style.removeProperty('--elastic-x');
    el.style.removeProperty('--elastic-y');
  }, 420);
  if (active === p) active = null;
}

function pull(el: HTMLElement, axis: Axis, delta: number) {
  if (!active || active.el !== el || active.axis !== axis) {
    if (active) release(active);
    active = { el, axis, offset: 0, timer: 0 };
  }
  const p = active;
  // Content moves opposite to the scroll direction (scrolling down at the
  // bottom pulls the list up).
  p.offset -= delta;
  // Never pull the other way past rest.
  if (Math.sign(p.offset) === Math.sign(delta)) p.offset = 0;
  apply(p);
}

function onWheel(e: WheelEvent) {
  if (e.ctrlKey || reduced()) return; // ctrl+wheel is zoom
  const axis: Axis = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? 'y' : 'x';
  const delta = axis === 'y' ? e.deltaY : e.deltaX;
  if (!delta) return;
  const el = scrollParent(e.target, axis);
  if (!el || !atEdge(el, axis, delta)) {
    if (active) release(active);
    return;
  }
  // Line/page wheel modes report small numbers; scale them to pixels.
  const px = e.deltaMode === 1 ? delta * 16 : e.deltaMode === 2 ? delta * el.clientHeight : delta;
  pull(el, axis, px * 0.5);
  window.clearTimeout(active!.timer);
  const p = active!;
  p.timer = window.setTimeout(() => release(p), RELEASE_MS);
}

// Touch: a drag that keeps going past the end of a list.
let touch: { x: number; y: number; el: HTMLElement | null; axis: Axis | null } | null = null;

function onTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1 || reduced()) return;
  const t = e.touches[0];
  touch = { x: t.clientX, y: t.clientY, el: null, axis: null };
}

function onTouchMove(e: TouchEvent) {
  if (!touch || e.touches.length !== 1) return;
  const t = e.touches[0];
  const dx = touch.x - t.clientX;
  const dy = touch.y - t.clientY;
  touch.x = t.clientX;
  touch.y = t.clientY;
  const axis: Axis = touch.axis ?? (Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x');
  touch.axis = axis;
  const delta = axis === 'y' ? dy : dx;
  if (!delta) return;
  const el = touch.el ?? scrollParent(e.target, axis);
  if (!el) return;
  touch.el = el;
  if (active?.el === el && active.offset !== 0) {
    // Already stretched: moving back toward rest relaxes it first.
    pull(el, axis, delta);
    return;
  }
  if (atEdge(el, axis, delta)) pull(el, axis, delta);
}

function onTouchEnd() {
  if (active) release(active);
  touch = null;
}

let installed = false;

/** Call once at start-up. */
export function installElasticScroll() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  document.addEventListener('wheel', onWheel, { passive: true, capture: true });
  document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
  document.addEventListener('touchmove', onTouchMove, { passive: true, capture: true });
  document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
  document.addEventListener('touchcancel', onTouchEnd, { passive: true, capture: true });
}
