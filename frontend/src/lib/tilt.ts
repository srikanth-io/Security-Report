/**
 * 3D tilt: cards marked `data-tilt` and every `Button` turn towards the pointer,
 * lit from where it is, and ease back when it leaves. One document-level
 * controller drives them all: a card only adds the attribute (its value is the
 * strongest angle in degrees, 6 by default), a button needs nothing. A child
 * with the class `tilt-pop` floats above its card (motion.css).
 *
 * Buttons also sink while pressed. The smaller the button, the further it
 * turns; fields that open a list, tabs, rows and switches stay flat.
 *
 * Only `transform` and custom properties are written, once per frame, and the
 * loop stops when everything is at rest. Mouse and pen only; off under
 * prefers-reduced-motion.
 */
type State = {
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** Light, 0 to 1. */
  l: number;
  tl: number;
  /** Pressed, 0 to 1. */
  p: number;
  tp: number;
  max: number;
  depth: number;
  /** The transform the element has by itself (a centred clear button, say). */
  own: string;
};
type Kind = 'card' | 'button';

/** Set by the shared `Button`. A plain <button> around a row, a picture or a
 *  word is content, not a button to look at: it stays flat. */
const BUTTON = '[data-btn]';
const FLAT =
  ':disabled, [aria-disabled="true"], [role="switch"], [role="radio"], [role="checkbox"], [role="tab"], [role="option"], [role^="menuitem"], [aria-haspopup="listbox"], .border-input[aria-haspopup="dialog"], [data-tilt], [data-flat]';

const live = new Map<HTMLElement, State>();
const current: Record<Kind, { el: HTMLElement; box: DOMRect } | null> = { card: null, button: null };
let raf = 0;
let last = 0;

const near = (a: number, b: number, by = 0.02) => Math.abs(a - b) < by;

function frame(now: number) {
  // Frame-rate independent easing: the same feel at 60 and 144 Hz.
  const dt = Math.min(64, now - last);
  const k = 1 - Math.exp(-dt / 90);
  const kp = 1 - Math.exp(-dt / 45); // a press answers faster
  last = now;
  for (const [el, s] of live) {
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    s.l += (s.tl - s.l) * k;
    s.p += (s.tp - s.p) * kp;
    const rest = !s.tl && !s.tp && near(s.x, 0) && near(s.y, 0) && near(s.l, 0) && near(s.p, 0, 0.01);
    if (rest || !el.isConnected) {
      el.style.transform = '';
      el.style.removeProperty('--tilt-l');
      el.removeAttribute('data-tilting');
      live.delete(el);
      continue;
    }
    el.style.transform = `${s.own}perspective(${s.depth}px) rotateX(${s.x.toFixed(3)}deg) rotateY(${s.y.toFixed(3)}deg) scale(${(1 - s.p * 0.05).toFixed(4)})`;
    el.style.setProperty('--tilt-l', s.l.toFixed(3));
  }
  raf = live.size ? requestAnimationFrame(frame) : 0;
}

function stateOf(el: HTMLElement, kind: Kind): State {
  let s = live.get(el);
  if (!s) {
    const own = kind === 'button' ? getComputedStyle(el).transform : 'none';
    const max = kind === 'card' ? Number(el.dataset.tilt) || 6 : Math.max(2.5, Math.min(13, 900 / el.offsetWidth));
    s = { x: 0, y: 0, tx: 0, ty: 0, l: 0, tl: 0, p: 0, tp: 0, max, depth: kind === 'card' ? 900 : 420, own: own === 'none' ? '' : `${own} ` };
    live.set(el, s);
    el.setAttribute('data-tilting', kind);
  }
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  return s;
}

function leave(kind: Kind) {
  const c = current[kind];
  current[kind] = null;
  if (c) Object.assign(stateOf(c.el, kind), { tx: 0, ty: 0, tl: 0, tp: 0 });
}

function follow(kind: Kind, found: HTMLElement | null, e: PointerEvent) {
  const c = current[kind];
  // A turned button's edge moves a little: it stays the one pointed at for as
  // long as the pointer is inside the place it has at rest.
  const stays = kind === 'button' && !found && c?.el.isConnected && e.clientX >= c.box.left && e.clientX <= c.box.right && e.clientY >= c.box.top && e.clientY <= c.box.bottom;
  const el = stays ? c!.el : found;
  if (el !== c?.el) {
    leave(kind);
    if (el) current[kind] = { el, box: el.getBoundingClientRect() };
  }
  if (!el) return;
  const r = kind === 'card' ? el.getBoundingClientRect() : current[kind]!.box;
  const px = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
  const py = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
  const s = stateOf(el, kind);
  Object.assign(s, { tx: -py * s.max, ty: px * s.max, tl: 1 });
  el.style.setProperty('--tilt-x', `${((px + 1) * 50).toFixed(1)}%`);
  el.style.setProperty('--tilt-y', `${((py + 1) * 50).toFixed(1)}%`);
}

export function installTilt() {
  const w = window as { __tilt?: boolean };
  if (w.__tilt) return;
  w.__tilt = true;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const buttonAt = (t: EventTarget | null) => {
    const el = (t as Element | null)?.closest<HTMLElement>(BUTTON) ?? null;
    return el && !el.matches(FLAT) ? el : null;
  };
  const clear = () => {
    leave('card');
    leave('button');
  };
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || reduce.matches) return;
      follow('card', (e.target as Element | null)?.closest<HTMLElement>('[data-tilt]') ?? null, e);
      follow('button', buttonAt(e.target), e);
    },
    { passive: true },
  );
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || reduce.matches || e.button !== 0) return;
    const el = buttonAt(e.target);
    if (el) stateOf(el, 'button').tp = 1;
  });
  for (const type of ['pointerup', 'pointercancel', 'dragend']) {
    document.addEventListener(type, () => live.forEach((s) => (s.tp = 0)), true);
  }
  // Scrolling moves the button away from the place it was measured at.
  document.addEventListener('scroll', () => leave('button'), { passive: true, capture: true });
  document.documentElement.addEventListener('pointerleave', clear);
}
