import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ui } from '@security-report/content';
import { ChevronRight } from '../icons';
import { SeverityBadge } from '../severity-badge';
import { Scene3D } from '../three/scene';
import type { SceneItem, SceneKind } from '../three/scene-canvas';
import { Card } from '../ui/card';
import { Skeleton } from '../ui/misc';
import { SEVERITY_TOKENS } from './chart-colors';
import { COUNTED_SEVERITIES, type EngagementRow } from './use-engagement-rows';

const t = ui.home.securityMap;

/** Rows beside the scene; the rest are in the scene and in the table below. */
const LISTED = 3;
/** More beacons than this cannot be told apart. */
const MAX_BEACONS = 60;

export type MapEntry = SceneItem & { to: string; severity?: string };

/**
 * The security map: a headline that says where things stand, the items that
 * need work first, and a 3D scene with one mark per item. Pointing at a row turns
 * the scene to its mark; clicking a mark opens the same page as the row does.
 * Everything in the scene is also in the text, so it is decoration
 * for screen readers and the keyboard.
 */
export function SecurityMap({
  scene,
  eyebrow,
  headline,
  body,
  entries,
  action,
}: {
  /** The screen's own scene; no other screen uses it. */
  scene: SceneKind;
  eyebrow: string;
  headline: string;
  body: string;
  /** Most urgent first. */
  entries: MapEntry[];
  action?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const [focus, setFocus] = React.useState<string | null>(null);
  const beacons = entries.slice(0, MAX_BEACONS);
  return (
    <Card className="security-map relative isolate flex flex-wrap items-stretch overflow-hidden">
      <div className="z-[1] flex min-w-0 flex-[1_1_340px] flex-col justify-center gap-4 p-5 sm:p-7">
        <div className="m-stagger flex flex-col gap-1.5">
          <div className="text-xs font-semibold text-muted-foreground">{eyebrow}</div>
          <h2 className="m-0 font-display text-[clamp(1.5rem,1.1rem+1.4vw,2.25rem)] font-bold leading-[1.1] tracking-[-0.03em]">{headline}</h2>
          <p className="m-0 max-w-[46ch] text-sm text-muted-foreground">{body}</p>
        </div>
        {entries.length > 0 && (
          <ul className="m-stagger m-0 flex list-none flex-col gap-1 p-0" onPointerLeave={() => setFocus(null)}>
            {entries.slice(0, LISTED).map((e) => (
              <li key={e.id}>
                <Link
                  to={e.to}
                  onPointerEnter={() => setFocus(e.id)}
                  onFocus={() => setFocus(e.id)}
                  onBlur={() => setFocus(null)}
                  className="flex min-h-11 items-center gap-3 rounded-lg px-2.5 py-1.5 text-foreground no-underline hover:bg-muted hover:opacity-100"
                >
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: `rgb(var(${e.token}))` }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{e.title}</span>
                    {e.detail && <span className="block truncate text-xs text-muted-foreground">{e.detail}</span>}
                  </span>
                  {e.severity && <SeverityBadge severity={e.severity} />}
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {action}
      </div>
      <Scene3D
        kind={scene}
        items={beacons}
        focus={focus}
        onSelect={(id) => {
          const hit = entries.find((e) => e.id === id);
          if (hit) navigate(hit.to);
        }}
        className="min-h-[280px] flex-[1_1_380px] sm:min-h-[360px]"
      />
    </Card>
  );
}

const worst = (r: EngagementRow) => COUNTED_SEVERITIES.find((s) => r.counts[s] > 0);

/** The map of a set of engagements: the dashboard's, or one client's. */
export function EngagementsMap({ scene, rows, loading, eyebrow = t.eyebrow, action }: { scene: keyof typeof t.body; rows: EngagementRow[]; loading: boolean; eyebrow?: string; action?: React.ReactNode }) {
  const entries = React.useMemo<MapEntry[]>(() => {
    const rank = (r: EngagementRow) => COUNTED_SEVERITIES.reduce((n, s) => n * 1000 + Math.min(999, r.counts[s]), 0);
    const most = Math.max(1, ...rows.map((r) => r.live));
    return [...rows]
      .sort((a, b) => rank(b) - rank(a))
      .map((r) => {
        const severity = worst(r);
        return {
          id: r.engagement.id,
          to: `/engagements/${r.engagement.id}`,
          title: r.engagement.title,
          detail: t.detail(r.engagement.client.name, r.live),
          token: severity ? SEVERITY_TOKENS[severity] : '--ter',
          weight: Math.sqrt(r.live / most),
          group: r.engagement.client.id,
          severity,
        };
      });
  }, [rows]);

  if (loading) {
    return (
      <div role="status" aria-label={t.loading}>
        <Skeleton className="h-[360px] rounded-2xl" />
      </div>
    );
  }
  const top = COUNTED_SEVERITIES.find((s) => rows.some((r) => r.counts[s] > 0));
  const n = top ? rows.reduce((sum, r) => sum + r.counts[top], 0) : 0;
  return (
    <SecurityMap
      scene={scene}
      eyebrow={eyebrow}
      headline={rows.length === 0 ? t.empty.title : top ? t.headline(n, top) : t.clear.title}
      body={rows.length === 0 ? t.empty.body : top ? t.body[scene](rows.filter((r) => r.counts[top] > 0).length) : t.clear.body}
      entries={entries}
      action={action}
    />
  );
}
