import type { DragEvent } from 'react';

/**
 * A full-size copy of the dragged card that follows the pointer.
 *
 * The browser's own drag image is translucent and, for a wide card, cut and
 * faded at the edges. This hides it and moves an opaque clone of the card
 * instead, held where it was grabbed. Drop logic stays native drag and drop.
 */

// A 1x1 transparent GIF, decoded up front so setDragImage can use it at once.
const EMPTY =
  typeof Image === 'undefined'
    ? null
    : Object.assign(new Image(), { src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' });

let active: (() => void) | null = null;

export function startDragPreview(e: DragEvent<HTMLElement>, el: HTMLElement = e.currentTarget) {
  active?.();
  const rect = el.getBoundingClientRect();
  const dx = e.clientX - rect.left;
  const dy = e.clientY - rect.top;

  const ghost = el.cloneNode(true) as HTMLElement;
  // Clones keep the attribute value, not what was typed: copy live values.
  const from = el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select');
  const to = ghost.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select');
  from.forEach((src, i) => {
    if (to[i]) to[i].value = src.value;
  });
  ghost.removeAttribute('id');
  ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('inert', '');

  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const lift = still ? '' : ' rotate(1deg) scale(1.02)';
  const place = (x: number, y: number) => {
    ghost.style.transform = `translate3d(${x - dx}px, ${y - dy}px, 0)${lift}`;
  };
  Object.assign(ghost.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    zIndex: '9999',
    pointerEvents: 'none',
    opacity: '1',
    background: 'rgb(var(--card))',
    boxShadow: '0 18px 40px -12px rgb(0 0 0 / 0.35)',
    transition: 'none',
    willChange: 'transform',
  });
  place(e.clientX, e.clientY);
  document.body.appendChild(ghost);
  if (EMPTY) e.dataTransfer.setDragImage(EMPTY, 0, 0);

  const onOver = (ev: globalThis.DragEvent) => {
    if (ev.clientX || ev.clientY) place(ev.clientX, ev.clientY);
  };
  const stop = () => {
    document.removeEventListener('dragover', onOver, true);
    window.removeEventListener('dragend', stop, true);
    window.removeEventListener('drop', stop, true);
    ghost.remove();
    if (active === stop) active = null;
  };
  document.addEventListener('dragover', onOver, true);
  window.addEventListener('dragend', stop, true);
  window.addEventListener('drop', stop, true);
  active = stop;
}
