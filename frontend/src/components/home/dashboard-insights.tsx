// Dashboard insight cards: Overdue fixes, Testing windows, Coverage progress
// and the OWASP Top 10 heatmap. Everything is derived on the client from
// existing endpoints and never stored. A card with nothing to show renders
// nothing, so the dashboard's wrapping row closes the gap.
import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { isLive } from '../../lib/status';
import { OWASP_TOP_10_2025 } from '../../lib/types';
import { SectionCard } from '../ui/card';
import { Skeleton } from '../ui/misc';
import { Mono } from '../page';
import { SeverityBadge } from '../severity-badge';
import { ChevronRight } from '../icons';
import { engagementTabHref } from '../engagement-header';
import { formatDate } from './format';
import type { EngagementRow, RoundSnapshot } from './use-engagement-rows';

const t = ui.home.dashboard;
const DAY = 86_400_000;

/** Whole days from a to b, both taken as calendar dates (UTC). */
function daysBetween(a: string | Date, b: string | Date) {
  const d = (v: string | Date) => Date.parse((typeof v === 'string' ? v : v.toISOString()).slice(0, 10));
  return Math.round((d(b) - d(a)) / DAY);
}

const rowLink = 'm-lift flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-foreground no-underline hover:bg-muted/40';

/* ---------------------------------------------------------------- Overdue */

// Default roadmap buckets (CLAUDE.md §7): Critical/High P0 7 days,
// Medium P1 30 days, Low/Info P2 90 days.
function bucketOf(severity: string): { bucket: 'P0' | 'P1' | 'P2'; days: number } {
  if (severity === 'Critical' || severity === 'High') return { bucket: 'P0', days: 7 };
  if (severity === 'Medium') return { bucket: 'P1', days: 30 };
  return { bucket: 'P2', days: 90 };
}

const MAX_OVERDUE = 6;

export function OverdueFixesCard({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const o = t.overdue;
  // The deadline runs from the latest issued report: that is when the client
  // was told about the finding.
  const issued = rows.map((r) => {
    const sorted = [...r.rounds].sort((a, b) => b.seq - a.seq);
    return sorted.find((x) => x.status === 'issued' && x.reportDate) ?? null;
  });
  const extra = useQueries({
    queries: rows.map((r, i) => ({
      queryKey: ['snapshots', issued[i]?.id ?? 'none'],
      queryFn: () => api.get<RoundSnapshot[]>(`/rounds/${issued[i]!.id}/listSnapshots`),
      enabled: !!issued[i] && issued[i]!.id !== r.round?.id,
    })),
  });

  const today = new Date();
  const items = rows
    .flatMap((r, i) => {
      const round = issued[i];
      if (!round?.reportDate) return [];
      const snaps = round.id === r.round?.id ? r.snapshots : extra[i]?.data ?? [];
      return snaps
        .filter((s) => isLive(s.status))
        .map((s) => {
          const { bucket, days } = bucketOf(s.severity);
          const due = new Date(Date.parse(round.reportDate!.slice(0, 10)) + days * DAY);
          return { row: r, roundId: round.id, snap: s, bucket, due, late: daysBetween(due, today) };
        })
        .filter((x) => x.late > 0);
    })
    .sort((a, b) => b.late - a.late);

  const checking = loading || extra.some((q) => q.isLoading);
  if (!checking && items.length === 0) return null;

  return (
    <SectionCard title={o.title} description={o.description}>
      {checking && items.length === 0 ? (
        <div role="status" aria-label={o.loading}>
          <Skeleton className="h-[120px] rounded-xl" />
        </div>
      ) : (
        <ul className="card-scroll m-stagger m-0 flex list-none flex-col gap-2 p-0">
          {items.slice(0, MAX_OVERDUE).map(({ row, roundId, snap, bucket, due, late }) => (
            <li key={`${row.engagement.id}-${snap.findingId}`}>
              <Link to={`/engagements/${row.engagement.id}/rounds/${roundId}/findings/${snap.findingId}`} className={rowLink}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {snap.finding?.code && <Mono className="shrink-0 text-muted-foreground">{snap.finding.code}</Mono>}
                    <span className="truncate text-sm font-semibold">{snap.finding?.title ?? snap.findingId}</span>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {row.engagement.title} · {o.bucket(bucket, formatDate(due.toISOString().slice(0, 10)))}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <SeverityBadge severity={snap.severity} />
                  <span className="text-xs font-semibold text-sev-critical">{o.daysOverdue(late)}</span>
                </div>
              </Link>
            </li>
          ))}
          {items.length > MAX_OVERDUE && (
            <li className="px-1 text-xs text-muted-foreground">{o.more(items.length - MAX_OVERDUE)}</li>
          )}
        </ul>
      )}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- Windows */

const UPCOMING_DAYS = 7;

type WindowItem = { r: EngagementRow; kind: 'running' | 'upcoming' | 'ended'; n: number; order: number };

export function TestingWindowsCard({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const w = t.windows;
  const today = new Date();
  const items = rows
    .flatMap((r): WindowItem[] => {
      const { windowStart: start, windowEnd: end } = r.engagement;
      if (!start || !end) return [];
      const toStart = daysBetween(today, start);
      const toEnd = daysBetween(today, end);
      const hasIssued = r.rounds.some((x) => x.status === 'issued');
      if (toStart <= 0 && toEnd >= 0) return [{ r, kind: 'running', n: toEnd, order: 0 }];
      if (toStart > 0 && toStart <= UPCOMING_DAYS) return [{ r, kind: 'upcoming', n: toStart, order: 1 }];
      if (toEnd < 0 && !hasIssued) return [{ r, kind: 'ended', n: -toEnd, order: 2 }];
      return [];
    })
    .sort((a, b) => a.order - b.order || a.n - b.n);

  if (loading || items.length === 0) return null;

  const tone = { running: 'bg-state-ok', upcoming: 'bg-sev-low', ended: 'bg-sev-high' };
  return (
    <SectionCard title={w.title} description={w.description}>
      <ul className="card-scroll m-stagger m-0 flex list-none flex-col gap-2 p-0">
        {items.map(({ r, kind, n }) => (
          <li key={r.engagement.id}>
            <Link to={engagementTabHref(r.engagement.id, 'overview')} className={rowLink}>
              <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${tone[kind]}`} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{r.engagement.title}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {r.engagement.client.name} · {w.range(formatDate(r.engagement.windowStart!), formatDate(r.engagement.windowEnd!))}
                </div>
              </div>
              <span className="shrink-0 text-xs font-semibold">{w[kind](n)}</span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/* --------------------------------------------------------------- Coverage */

type TestCase = { id: string; result: 'pass' | 'fail' | 'not-tested' | 'n/a' };

export function CoverageProgressCard({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const c = t.coverage;
  const drafts = rows.filter((r) => r.round?.status === 'draft');
  const cases = useQueries({
    queries: drafts.map((r) => ({
      queryKey: ['test-cases', r.engagement.id],
      queryFn: () => api.get<TestCase[]>(`/engagements/${r.engagement.id}/listTestCases`),
    })),
  });
  const checking = loading || cases.some((q) => q.isLoading);
  if (!checking && drafts.length === 0) return null;

  return (
    <SectionCard title={c.title} description={c.description}>
      {checking && drafts.length === 0 ? (
        <div role="status" aria-label={c.loading}>
          <Skeleton className="h-[120px] rounded-xl" />
        </div>
      ) : (
        <>
          <ul className="card-scroll m-stagger m-0 flex list-none flex-col gap-2 p-0">
            {drafts.map((r, i) => {
              const list = cases[i]?.data ?? [];
              const n = { pass: 0, fail: 0, na: 0, notTested: 0 };
              for (const tc of list) {
                if (tc.result === 'pass') n.pass += 1;
                else if (tc.result === 'fail') n.fail += 1;
                else if (tc.result === 'n/a') n.na += 1;
                else n.notTested += 1;
              }
              const total = list.length;
              const pct = (v: number) => `${total ? (v / total) * 100 : 0}%`;
              return (
                <li key={r.engagement.id}>
                  <Link to={engagementTabHref(r.engagement.id, 'coverage', r.round!.id)} className={`${rowLink} flex-col items-stretch gap-2`}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-semibold">
                        {r.engagement.title} <Mono className="text-muted-foreground">{r.round!.label}</Mono>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {cases[i]?.isLoading ? '…' : total ? c.run(total - n.notTested, total) : c.none}
                      </span>
                    </div>
                    <div
                      role="img"
                      aria-label={c.bar(n.pass, n.fail, n.na, n.notTested)}
                      className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
                    >
                      <span className="h-full bg-state-ok transition-[width] duration-500" style={{ width: pct(n.pass) }} />
                      <span className="h-full bg-sev-critical transition-[width] duration-500" style={{ width: pct(n.fail) }} />
                      <span className="h-full bg-input transition-[width] duration-500" style={{ width: pct(n.na) }} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground">
            <Legend className="bg-state-ok" label={c.legend.pass} />
            <Legend className="bg-sev-critical" label={c.legend.fail} />
            <Legend className="bg-input" label={c.legend.na} />
            <Legend className="bg-muted ring-1 ring-inset ring-border" label={c.legend.notTested} />
          </div>
        </>
      )}
    </SectionCard>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`size-2.5 rounded-sm ${className}`} />
      {label}
    </span>
  );
}

/* ------------------------------------------------------------------ OWASP */

type HeatHit = { row: EngagementRow; roundId: string; snap: RoundSnapshot };

export function OwaspHeatmapCard({ rows, loading }: { rows: EngagementRow[]; loading: boolean }) {
  const h = t.owasp;
  const [selected, setSelected] = useState<string | null>(null);
  const hits = new Map<string, HeatHit[]>();
  for (const r of rows) {
    if (!r.round) continue;
    for (const snap of r.snapshots) {
      const cat = snap.finding?.owaspTop10?.slice(0, 3);
      if (!cat || !isLive(snap.status)) continue;
      const list = hits.get(cat) ?? [];
      list.push({ row: r, roundId: r.round.id, snap });
      hits.set(cat, list);
    }
  }
  const max = Math.max(0, ...[...hits.values()].map((l) => l.length));
  if (loading || max === 0) return null;

  const picked = selected ? (hits.get(selected) ?? []) : [];
  const pickedFull = selected ? OWASP_TOP_10_2025.find((c) => c.startsWith(selected)) : undefined;
  const pickedName = pickedFull?.replace(/^A\d\d:\d{4}\s*/, '') ?? '';
  const order = ['Critical', 'High', 'Medium', 'Low', 'Informational'];
  picked.sort((x, y) => order.indexOf(x.snap.severity) - order.indexOf(y.snap.severity) || y.snap.cvssScore - x.snap.cvssScore);

  return (
    <SectionCard title={h.title} description={h.description} className="flex flex-col">
      {/* The grid grows to fill the card when the column is taller than its
          content: rows share the height (auto-rows-fr), so cells get bigger
          instead of leaving space under the card. */}
      <ul className="m-stagger m-0 grid min-h-0 flex-1 list-none auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-2 p-0">
        {OWASP_TOP_10_2025.map((full) => {
          const code = full.slice(0, 3);
          const name = full.replace(/^A\d\d:\d{4}\s*/, '');
          const n = hits.get(code)?.length ?? 0;
          const active = selected === code;
          // Neutral two-band scale (no hue). Low counts are a light grey with
          // dark text; high counts a dark grey with light text, so the text
          // never sits on a mid grey it cannot be read against.
          const ratio = n / max;
          const alpha = n === 0 ? 0 : ratio <= 0.5 ? 0.1 + 0.25 * (ratio / 0.5) : 0.72 + 0.28 * ((ratio - 0.5) / 0.5);
          const dark = alpha > 0.5;
          return (
            <li key={code} className="min-w-0">
              <button
                type="button"
                disabled={n === 0}
                aria-pressed={active}
                aria-label={h.cell(code, name, n)}
                onClick={() => setSelected(active ? null : code)}
                className={`m-press flex h-full min-h-[78px] w-full flex-col justify-between gap-1 rounded-xl border p-2.5 text-left transition-[box-shadow,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-default ${active ? 'border-primary ring-2 ring-primary ring-offset-2 ring-offset-card' : 'border-border'} ${n === 0 ? 'bg-muted/50' : 'cursor-pointer hover:shadow-md'} ${dark ? 'text-primary-foreground' : 'text-foreground'}`}
                style={n ? { backgroundColor: `rgb(var(--pri) / ${alpha.toFixed(2)})` } : undefined}
              >
                <span className="flex w-full items-baseline justify-between gap-2">
                  <Mono className="text-xs font-semibold">{code}</Mono>
                  <span className="font-display text-lg font-semibold tabular-nums">{n}</span>
                </span>
                <span className={`line-clamp-2 text-[11px] leading-tight ${dark ? 'text-primary-foreground/90' : n > 0 ? 'text-foreground' : 'text-muted-foreground'}`}>{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {selected && picked.length > 0 ? (
        <div className="m-fade-in mt-3 flex flex-col gap-2" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 truncate text-sm font-semibold">
              <Mono className="mr-1.5">{selected}</Mono>
              {pickedName} · {h.matches(picked.length)}
            </div>
            <button type="button" onClick={() => setSelected(null)} className="shrink-0 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {h.clear}
            </button>
          </div>
          <ul className="card-scroll m-stagger m-0 flex list-none flex-col gap-2 p-0">
            {picked.map(({ row, roundId, snap }) => (
              <li key={`${row.engagement.id}-${snap.findingId}`}>
                <Link to={`/engagements/${row.engagement.id}/rounds/${roundId}/findings/${snap.findingId}`} className={rowLink}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {snap.finding?.code && <Mono className="shrink-0 text-muted-foreground">{snap.finding.code}</Mono>}
                      <span className="truncate text-sm font-semibold">{snap.finding?.title ?? snap.findingId}</span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {row.engagement.title}{row.round ? ` · ${row.round.label}` : ''} · {snap.status}
                    </div>
                  </div>
                  <SeverityBadge severity={snap.severity} />
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </SectionCard>
  );
}
