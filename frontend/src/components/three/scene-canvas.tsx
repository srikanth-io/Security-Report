import * as React from 'react';
import { CellScene } from './cell-scene';
import { GardenScene } from './garden-scene';
import { GlobeScene } from './globe-scene';
import { SlabsScene } from './slabs-scene';
import type { SceneNode, Stage, StageOptions } from './stage';

export type SceneItem = SceneNode & { title: string; detail?: string };

/** Each scene belongs to one screen; a new screen gets a new scene. */
const SCENES = {
  globe: GlobeScene, // dashboard
  garden: GardenScene, // client
  cell: CellScene, // engagement overview
  slabs: SlabsScene, // sign-in
} satisfies Record<string, new (canvas: HTMLCanvasElement, opts: StageOptions) => Stage>;

export type SceneKind = keyof typeof SCENES;

export type SceneProps = { kind: SceneKind; items?: SceneItem[]; focus?: string | null; onSelect?: (id: string) => void };

const NONE: SceneItem[] = [];

/** The canvas and its floating label. Loaded on demand through `Scene3D`. */
export default function SceneCanvas({ kind, items = NONE, focus, onSelect }: SceneProps) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const label = React.useRef<HTMLDivElement>(null);
  const scene = React.useRef<Stage | null>(null);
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
    // Above the item, or under it near the top edge.
    const above = y - el.offsetHeight - 14;
    const top = above >= 4 ? above : Math.min(box.clientHeight - el.offsetHeight - 4, y + 16);
    el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }, []);
  // Again once another item's text is in it, before it is painted.
  React.useLayoutEffect(place, [pointed, place]);

  React.useEffect(() => {
    if (!canvas.current) return;
    const s = new SCENES[kind](canvas.current, {
      onPoint: (id, x, y) => {
        at.current = { x, y };
        setPointed(id);
        if (id) place();
      },
      onSelect: (id) => select.current?.(id),
    });
    s.start();
    scene.current = s;
    return () => {
      scene.current = null;
      s.dispose();
    };
  }, [kind, place]);

  // Rebuilt only when an item really changed, not on every refetch.
  const key = JSON.stringify(items.map((i) => [i.id, i.token, i.weight, i.group]));
  React.useEffect(() => {
    scene.current?.setNodes(items);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, kind]);
  React.useEffect(() => scene.current?.focus(focus ?? null), [focus, key, kind]);

  const shown = items.find((i) => i.id === pointed);
  return (
    <>
      <canvas ref={canvas} data-scene={kind} className="absolute inset-0 touch-pan-y outline-none" style={{ opacity: 0 }} />
      <div ref={label} className="scene-label" data-on={shown?.title ? '' : undefined}>
        <div className="line-clamp-2 text-sm font-semibold leading-snug">{shown?.title}</div>
        {shown?.detail && <div className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{shown.detail}</div>}
      </div>
    </>
  );
}
