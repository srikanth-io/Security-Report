import * as React from 'react';
import { GlobeScene, type GlobeNode } from './globe-scene';

export type GlobeItem = GlobeNode & { title: string; detail?: string };

/** The canvas and its floating label. Loaded on demand through `Globe`. */
export default function GlobeCanvas({ items, focus, dark, onSelect }: { items: GlobeItem[]; focus?: string | null; dark?: boolean; onSelect?: (id: string) => void }) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const label = React.useRef<HTMLDivElement>(null);
  const scene = React.useRef<GlobeScene | null>(null);
  const select = React.useRef(onSelect);
  select.current = onSelect;
  const [pointed, setPointed] = React.useState<string | null>(null);

  const at = React.useRef({ x: 0, y: 0 });
  const place = React.useCallback(() => {
    const el = label.current;
    if (!el) return;
    const { x, y } = at.current;
    const box = el.parentElement!;
    const left = Math.max(4, Math.min(box.clientWidth - el.offsetWidth - 4, x - el.offsetWidth / 2));
    // Above the beacon, or under it near the top edge.
    const above = y - el.offsetHeight - 14;
    const top = above >= 4 ? above : Math.min(box.clientHeight - el.offsetHeight - 4, y + 16);
    el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }, []);
  // Again once another beacon's text is in it, before it is painted.
  React.useLayoutEffect(place, [pointed, place]);

  React.useEffect(() => {
    if (!canvas.current) return;
    const s = new GlobeScene(canvas.current, {
      dark,
      onPoint: (id, x, y) => {
        at.current = { x, y };
        setPointed(id);
        if (id) place();
      },
      onSelect: (id) => select.current?.(id),
    });
    scene.current = s;
    return () => {
      scene.current = null;
      s.dispose();
    };
  }, [dark, place]);

  // Rebuilt only when a beacon really changed, not on every refetch.
  const key = JSON.stringify(items.map((i) => [i.id, i.token, i.weight, i.group]));
  React.useEffect(() => {
    scene.current?.setNodes(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, dark]);
  React.useEffect(() => scene.current?.focus(focus ?? null), [focus, key, dark]);

  const shown = items.find((i) => i.id === pointed);
  return (
    <>
      <canvas ref={canvas} className="absolute inset-0 touch-pan-y outline-none" style={{ opacity: 0 }} />
      <div ref={label} className="globe-label" data-on={shown?.title ? '' : undefined}>
        <div className="line-clamp-2 text-sm font-semibold leading-snug">{shown?.title}</div>
        {shown?.detail && <div className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{shown.detail}</div>}
      </div>
    </>
  );
}
