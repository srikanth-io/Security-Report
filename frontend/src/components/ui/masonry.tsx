import * as React from 'react';

/**
 * Masonry for cards that are as tall as their content (user decision
 * 2026-12-21). Each card is measured and placed in the column that is
 * currently shortest, in the given order, so the columns end as close
 * together as the card sizes allow and a card moves to the other column when
 * that evens them out. Cards are absolutely positioned inside one container,
 * so moving one never remounts it (its state, open lists and queries stay).
 * A card that renders nothing has zero height and takes no slot or gap.
 */
export function Masonry({
  children,
  minColumnWidth = 460,
  gap = 16,
  className,
}: {
  children: React.ReactNode;
  minColumnWidth?: number;
  gap?: number;
  className?: string;
}) {
  const items = React.Children.toArray(children);
  const box = React.useRef<HTMLDivElement>(null);
  const refs = React.useRef<(HTMLDivElement | null)[]>([]);
  const [width, setWidth] = React.useState(0);
  const [layout, setLayout] = React.useState<{ pos: { x: number; y: number }[]; height: number } | null>(null);

  const columns = width ? Math.max(1, Math.floor((width + gap) / (minColumnWidth + gap))) : 1;
  const colWidth = columns > 1 ? (width - gap * (columns - 1)) / columns : width;

  const place = React.useCallback(() => {
    const tops = Array.from({ length: columns }, () => 0);
    const pos = refs.current.slice(0, items.length).map((el) => {
      const h = el?.offsetHeight ?? 0;
      const c = tops.indexOf(Math.min(...tops));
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
    return () => ro.disconnect();
  }, [place, items.length]);

  return (
    <div ref={box} className={className} style={{ position: 'relative', height: layout?.height ?? 0 }}>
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
