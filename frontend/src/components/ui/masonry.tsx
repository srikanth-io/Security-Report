import * as React from 'react';
import { REVEAL_EVENT } from './reveal-text';

/** The gap between cards in px: the same value as --section-gap in globals.css. */
const CARD_GAP = 12;

/** Above this many arrangements only the shortest-column rule is used. */
const MAX_ARRANGEMENTS = 10_000;
/** An arrangement must save this much height to replace the simple one, so cards do not swap for a few pixels. */
const WORTH_MOVING = 12;

/**
 * The column of each card. Starts from "next card into the shortest column",
 * then tries every other arrangement and takes the one with the least height.
 */
function assignColumns(heights: number[], columns: number): number[] {
  const cards = heights.flatMap((h, i) => (h > 0 ? [i] : []));
  const result = heights.map(() => 0);
  const tops = Array.from({ length: columns }, () => 0);
  for (const i of cards) {
    const c = tops.indexOf(Math.min(...tops));
    result[i] = c;
    tops[c]! += heights[i]! + CARD_GAP;
  }
  // The first card stays top left.
  const arrangements = columns ** Math.max(0, cards.length - 1);
  if (columns < 2 || arrangements > MAX_ARRANGEMENTS) return result;

  let best = Math.max(...tops) - WORTH_MOVING;
  let bestCode = -1;
  for (let code = 0; code < arrangements; code++) {
    tops.fill(0);
    let rest = code;
    cards.forEach((i, n) => {
      const c = n === 0 ? 0 : rest % columns;
      if (n > 0) rest = Math.floor(rest / columns);
      tops[c]! += heights[i]! + CARD_GAP;
    });
    const tallest = Math.max(...tops);
    if (tallest < best) {
      best = tallest;
      bestCode = code;
    }
  }
  if (bestCode < 0) return result;
  cards.forEach((i, n) => {
    result[i] = n === 0 ? 0 : bestCode % columns;
    if (n > 0) bestCode = Math.floor(bestCode / columns);
  });
  return result;
}

/**
 * Masonry for cards that are as tall as their content (user decision
 * 2026-12-21). Each card is measured, then the cards are shared out so the
 * columns end as close together as the card sizes allow (`assignColumns`); a
 * card moves to the other column when that evens them out. Cards are absolutely positioned inside one container,
 * so moving one never remounts it (its state, open lists and queries stay).
 * A card that renders nothing has zero height and takes no slot or gap.
 */
export function Masonry({
  children,
  minColumnWidth = 460,
  className,
}: {
  children: React.ReactNode;
  minColumnWidth?: number;
  className?: string;
}) {
  const gap = CARD_GAP;
  const items = React.Children.toArray(children);
  const box = React.useRef<HTMLDivElement>(null);
  const refs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [width, setWidth] = React.useState(0);
  const lastColumns = React.useRef<number[] | null>(null);
  const [layout, setLayout] = React.useState<{ pos: { x: number; y: number }[]; height: number } | null>(null);

  const columns = width ? Math.max(1, Math.floor((width + gap) / (minColumnWidth + gap))) : 1;
  const colWidth = columns > 1 ? (width - gap * (columns - 1)) / columns : width;

  const place = React.useCallback(() => {
    const tops = Array.from({ length: columns }, () => 0);
    const heights = refs.current.slice(0, items.length).map((el) => el?.offsetHeight ?? 0);
    // While a hover text is open inside (components/ui/reveal-text.tsx) a card
    // may change height; cards keep their columns so none jumps under the pointer.
    const held = !!box.current?.querySelector('[data-rv-open]') && lastColumns.current?.length === heights.length;
    const column = held ? lastColumns.current! : assignColumns(heights, columns);
    lastColumns.current = column;
    const pos = heights.map((h, i) => {
      const c = column[i]!;
      const p = { x: c * (colWidth + gap), y: tops[c]! };
      if (h > 0) tops[c] = tops[c]! + h + gap;
      return p;
    });
    const height = Math.max(0, Math.max(...tops) - gap);
    setLayout((prev) =>
      prev && prev.height === height && prev.pos.every((p, i) => p.x === pos[i]?.x && p.y === pos[i]?.y) && prev.pos.length === pos.length
        ? prev
        : { pos, height },
    );
  }, [columns, colWidth, gap, items.length]);

  // Container width (columns follow it).
  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Card heights change as data loads, lists open, etc.: re-place on any change.
  React.useLayoutEffect(() => {
    place();
    const ro = new ResizeObserver(() => place());
    refs.current.slice(0, items.length).forEach((el) => el && ro.observe(el));
    document.addEventListener(REVEAL_EVENT, place);
    return () => {
      ro.disconnect();
      document.removeEventListener(REVEAL_EVENT, place);
    };
  }, [place, items.length]);

  return (
    <div ref={box} className={className} style={{ position: 'relative', height: layout?.height ?? 0, marginTop: layout && layout.height === 0 ? -gap : undefined /* nothing to show: no second gap */ }}>
      {items.map((child, i) => {
        const p = layout?.pos[i];
        return (
          <div
            key={(React.isValidElement(child) && child.key) || i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className="transition-[transform] duration-300 ease-out motion-reduce:transition-none"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: colWidth || '100%',
              transform: p ? `translate(${p.x}px, ${p.y}px)` : undefined,
              visibility: p ? 'visible' : 'hidden',
            }}
          >
            {child}
          </div>
        );
      })}
    </div>
  );
}
