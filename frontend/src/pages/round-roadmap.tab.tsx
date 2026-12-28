import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X, Check, RefreshCw, Grid3x3 } from '../components/icons';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import type { FindingListItem } from '../lib/types';
import { isLive } from '../lib/status';
import { Alert } from '../components/ui/alert';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { REVEAL_GROUP, RevealText } from '../components/ui/reveal-text';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { ErrorState, LockedBanner } from '../components/page';
import { SectionCard } from '../components/ui/card';
import { PageLoader } from '../components/math-loader';
import { RoadmapCard } from '../components/finding/roadmap-card';
import { FindingPicker } from '../components/finding/finding-picker';
import { useToast } from '../providers/toast.provider';
import { GripDots } from '../components/ui/grip-dots';
import { startDragPreview } from '../lib/drag-preview';

/** P0-P2 are suggested from severity; the tester can add columns P3..P9. */
type Priority = string;
const PRIORITIES: Priority[] = ['P0', 'P1', 'P2'];
const MAX_COLUMNS = 10;
const isBase = (p: Priority) => PRIORITIES.includes(p);
const byPriority = (a: { priority: string }, b: { priority: string }) =>
  a.priority.localeCompare(b.priority, undefined, { numeric: true });

// Tinted bucket label: P0 urgent, P1 soon, P2 later (same tones as severity badges).
type Drag =
  | { kind: 'action'; from: Priority; index: number }
  | { kind: 'finding'; from: Priority; index: number; id: string };

/** Fix-within choices; a saved value that is not one of them stays listed. */
const TIMELINE_DAYS = [7, 14, 30, 45, 60, 90, 180];
function timelineOptions(current: string): string[] {
  const opts = TIMELINE_DAYS.map((n) => ui.finding.roadmap.days(n));
  return current && !opts.includes(current) ? [current, ...opts] : opts;
}

const toneOf = (p: Priority) => PRIORITY_TONE[p] ?? 'bg-muted text-foreground';

const PRIORITY_TONE: Record<Priority, string> = {
  P0: 'bg-sev-critical/13 text-sev-critical',
  P1: 'bg-sev-medium/13 text-sev-medium',
  P2: 'bg-sev-low/13 text-sev-low',
};

type RoadmapItem = {
  findingIds: string[];
  /** Tester-given name; empty shows "Action N". */
  title?: string;
  actionText: string;
  order: number;
};

type RoadmapBucket = {
  priority: Priority;
  /** Name of a column the tester added (P3+); empty shows the code. */
  label?: string;
  timeline: string;
  items: RoadmapItem[];
};

type ServerRoadmapItem = {
  id: string;
  order: number;
  title?: string | null;
  actionText: string;
  findingIds: string; // JSON-encoded string[] from SQLite
};

type ServerRoadmapBucket = {
  id: string;
  priority: Priority;
  label?: string | null;
  timeline: string;
  items: ServerRoadmapItem[];
};

type RoundWithRoadmap = {
  id: string;
  status: 'draft' | 'issued';
  roadmapBuckets: ServerRoadmapBucket[];
};

type SnapshotRow = { findingId: string; status: string; severity: string };

const DEFAULT_BUCKETS: RoadmapBucket[] = [
  { priority: 'P0', timeline: '7 days', items: [] },
  { priority: 'P1', timeline: '30 days', items: [] },
  { priority: 'P2', timeline: '90 days', items: [] },
];

// §7: Critical / High → P0, Medium → P1, Low / Informational → P2.
function suggestedBucket(severity: string): Priority {
  if (severity === 'Critical' || severity === 'High') return 'P0';
  if (severity === 'Medium') return 'P1';
  return 'P2';
}

/**
 * Remediation roadmap (L16): three buckets. Each bucket holds actions; an
 * action is its text plus the findings it covers. Save is one PUT with the
 * whole board.
 */
export function RoadmapTab({
  engagementId,
  roundId,
  locked,
}: {
  engagementId: string;
  roundId: string;
  locked: boolean;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const t = ui.finding.roadmap;

  const round = useQuery({
    queryKey: ['round', roundId],
    queryFn: () => api.get<RoundWithRoadmap>(`/rounds/getRound/${roundId}`),
  });

  const findings = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/listFindings`),
  });

  // Severity and status of each finding in this round: badges on the cards,
  // the suggested buckets and the "not in a bucket" notice.
  const snaps = useQuery({
    queryKey: ['snapshots', roundId],
    queryFn: () => api.get<SnapshotRow[]>(`/rounds/${roundId}/listSnapshots`),
  });

  const [buckets, setBuckets] = useState<RoadmapBucket[]>(DEFAULT_BUCKETS);
  const [picker, setPicker] = useState<{ bucket: Priority; item: number } | null>(null);
  const [removing, setRemoving] = useState<{ bucket: Priority; item: number } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  // Hydrate from the server once per round. If the round carries no buckets
  // the defaults stay, so the tester sees a workable board; Save writes
  // whatever is on screen. A background refetch must not replace edits.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!round.data || loadedFor.current === roundId) return;
    loadedFor.current = roundId;
    const server = round.data.roadmapBuckets ?? [];
    const all = [...PRIORITIES, ...server.map((b) => b.priority).filter((p) => !isBase(p))].sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    );
    setBuckets(
      all.map((p) => {
        const found = server.find((b) => b.priority === p);
        return {
          priority: p,
          label: found?.label ?? '',
          timeline: found?.timeline ?? DEFAULT_BUCKETS.find((d) => d.priority === p)?.timeline ?? '',
          items: (found?.items ?? []).map((it) => ({
            findingIds: safeParseStringArray(it.findingIds),
            title: it.title ?? '',
            actionText: it.actionText,
            order: it.order,
          })),
        };
      }),
    );
    setShowErrors(false);
  }, [round.data, roundId]);

  const findingById = useMemo(() => {
    const m = new Map<string, FindingListItem>();
    for (const f of findings.data ?? []) m.set(f.id, f);
    return m;
  }, [findings.data]);

  const snapById = useMemo(() => {
    const m = new Map<string, SnapshotRow>();
    for (const s of snaps.data ?? []) m.set(s.findingId, s);
    return m;
  }, [snaps.data]);

  const save = useMutation({
    mutationFn: () =>
      api.put(`/rounds/${roundId}/updateRoadmap`, {
        buckets: buckets.map((b) => ({
          priority: b.priority,
          label: b.label?.trim() || null,
          timeline: b.timeline,
          items: b.items.map((it, i) => ({
            findingIds: it.findingIds,
            title: it.title?.trim() || null,
            actionText: it.actionText,
            order: i + 1,
          })),
        })),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['round', roundId] });
      setShowErrors(false);
      toast.success(t.toast.saved);
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      toast.error(t.toast.saveFailed, codeToText(code, ui.common.state.genericError));
    },
  });

  const invalid = buckets.some(
    (b) => !b.timeline.trim() || b.items.some((it) => !it.actionText.trim() || it.findingIds.length === 0),
  );

  function onSave() {
    if (invalid) {
      setShowErrors(true);
      return;
    }
    save.mutate();
  }

  // Drag and drop between buckets (Jira-style board). `armed` is set by an
  // action card's grip so its textarea keeps normal text selection.
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  function endDrag() {
    setDrag(null);
    setOver(null);
    setArmed(null);
  }

  /** Move a whole action (with its findings) to a bucket, before `toIndex` or at the end. */
  function moveAction(from: Priority, index: number, to: Priority, toIndex?: number) {
    if (from === to && (toIndex === undefined ? false : toIndex === index)) return;
    setBuckets((prev) => {
      const item = prev.find((b) => b.priority === from)?.items[index];
      if (!item) return prev;
      return prev
        .map((b) => (b.priority === from ? { ...b, items: b.items.filter((_, i) => i !== index) } : b))
        .map((b) => {
          if (b.priority !== to) return b;
          const items = [...b.items];
          let at = toIndex ?? items.length;
          if (from === to && toIndex !== undefined && index < toIndex) at -= 1;
          items.splice(at, 0, item);
          return { ...b, items };
        });
    });
  }

  /** Drop a finding onto an action (`toIndex`) or onto a bucket's free space (new action). */
  function dropFinding(from: Priority, index: number, id: string, to: Priority, toIndex?: number) {
    if (from === to && toIndex === index) return;
    setBuckets((prev) =>
      prev.map((b) => {
        let items = b.priority === from
          ? b.items.map((it, i) => (i === index ? { ...it, findingIds: it.findingIds.filter((x) => x !== id) } : it))
          : b.items;
        if (b.priority === to) {
          items = toIndex === undefined
            ? [...items, { findingIds: [id], actionText: '', order: 0 }]
            : items.map((it, i) => (i === toIndex && !it.findingIds.includes(id) ? { ...it, findingIds: [...it.findingIds, id] } : it));
        }
        return items === b.items ? b : { ...b, items };
      }),
    );
  }

  /** Add the next column (P3, P4 … P9) at the right end of the board. */
  function addColumn() {
    setBuckets((prev) => {
      if (prev.length >= MAX_COLUMNS) return prev;
      const next = Math.max(...prev.map((b) => Number(b.priority.slice(1)) || 0)) + 1;
      return [...prev, { priority: `P${next}`, label: '', timeline: ui.finding.roadmap.days(90), items: [] }].sort(byPriority);
    });
  }
  function removeColumn(priority: Priority) {
    setBuckets((prev) => prev.filter((b) => b.priority !== priority || isBase(b.priority) || b.items.length > 0));
  }

  function patchBucket(priority: Priority, patch: Partial<RoadmapBucket>) {
    setBuckets((prev) => prev.map((b) => (b.priority === priority ? { ...b, ...patch } : b)));
  }

  function addItem(priority: Priority) {
    patchBucket(priority, {
      items: [
        ...(buckets.find((b) => b.priority === priority)?.items ?? []),
        { findingIds: [], title: '', actionText: '', order: 0 },
      ],
    });
  }

  function patchItem(priority: Priority, index: number, patch: Partial<RoadmapItem>) {
    const bucket = buckets.find((b) => b.priority === priority);
    if (!bucket) return;
    const items = bucket.items.map((it, i) => (i === index ? { ...it, ...patch } : it));
    patchBucket(priority, { items });
  }

  function removeItem(priority: Priority, index: number) {
    const bucket = buckets.find((b) => b.priority === priority);
    if (!bucket) return;
    patchBucket(priority, { items: bucket.items.filter((_, i) => i !== index) });
  }

  /** Move one finding to another bucket: into its first action, or a new one. */
  function moveFinding(from: Priority, index: number, id: string, to: Priority) {
    if (from === to) return;
    setBuckets((prev) =>
      prev.map((b) => {
        if (b.priority === from) {
          return {
            ...b,
            items: b.items.map((it, i) =>
              i === index ? { ...it, findingIds: it.findingIds.filter((x) => x !== id) } : it,
            ),
          };
        }
        if (b.priority === to) {
          if (b.items.length === 0) return { ...b, items: [{ findingIds: [id], actionText: '', order: 0 }] };
          return {
            ...b,
            items: b.items.map((it, i) =>
              i === 0 && !it.findingIds.includes(id) ? { ...it, findingIds: [...it.findingIds, id] } : it,
            ),
          };
        }
        return b;
      }),
    );
  }

  /** Put every live finding in the bucket its severity suggests. */
  function resetToSuggested() {
    const live = (snaps.data ?? []).filter((s) => isLive(s.status));
    setBuckets((prev) =>
      prev.map((b) => {
        const ids = live.filter((s) => suggestedBucket(s.severity) === b.priority).map((s) => s.findingId);
        if (ids.length === 0) return { ...b, items: [] };
        const actionText = b.items
          .map((it) => it.actionText.trim())
          .filter(Boolean)
          .join('\n');
        return { ...b, items: [{ findingIds: ids, actionText, order: 0 }] };
      }),
    );
    setConfirmReset(false);
  }

  if (round.isLoading) return <PageLoader label={t.loading} />;
  if (round.isError || !round.data) return <ErrorState onRetry={() => round.refetch()} />;

  const codeOf = (id: string) => findingById.get(id)?.code ?? id.slice(0, 6);

  // Every live finding must sit in exactly one bucket (§13).
  const placed = buckets.flatMap((b) => b.items.flatMap((it) => it.findingIds));
  const placedSet = new Set(placed);
  const unassigned = (snaps.data ?? []).filter((s) => isLive(s.status) && !placedSet.has(s.findingId));
  const duplicates = Array.from(new Set(placed.filter((id, i) => placed.indexOf(id) !== i)));

  const removingItem = removing
    ? buckets.find((b) => b.priority === removing.bucket)?.items[removing.item]
    : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-[var(--section-gap)]">
      {locked && <LockedBanner>{t.lockedBanner}</LockedBanner>}

      <SectionCard
        title={t.title}
        description={locked ? undefined : t.subtitle}
        action={
          !locked && (
            <div className="flex items-center gap-3">
              <Button aria-label={t.addColumn} variant="outline" size="icon-sm" disabled={buckets.length >= MAX_COLUMNS} onClick={addColumn}>
                <Grid3x3 aria-hidden="true" />
              </Button>
              {(snaps.data ?? []).some((s) => isLive(s.status)) && (
                <Button aria-label={t.reset} variant="outline" size="icon-sm" onClick={() => setConfirmReset(true)}>
                  <RefreshCw aria-hidden="true" />
                </Button>
              )}
              <Button size="icon-sm" aria-label={t.save} loading={save.isPending} onClick={onSave}>
                <Check aria-hidden="true" />
              </Button>
            </div>
          )
        }
      >
      {/* The card holds only the title, options and any warnings; the board
          sits below it on the page. */}
      {(showErrors && invalid) || unassigned.length > 0 || duplicates.length > 0 ? (
      <div className="flex flex-col gap-3">
      {!locked && showErrors && invalid && <Alert variant="error" title={t.errors.summary} />}
      {!locked && unassigned.length > 0 && (
        <Alert variant="warning" title={t.unassignedTitle(unassigned.length)}>
          {t.unassignedBody(unassigned.map((s) => codeOf(s.findingId)).join(', '))}
        </Alert>
      )}
      {!locked && duplicates.length > 0 && (
        <Alert variant="warning" title={t.duplicateTitle(duplicates.length)}>
          {t.duplicateBody(duplicates.map(codeOf).join(', '))}
        </Alert>
      )}
      </div>
      ) : null}
      </SectionCard>

      {/* Kanban board: one column per bucket, each on its own background,
          sized to its own content (stretched to one height only while dragging,
          to make room to drop). Columns share the width (min 320px) and the
          board scrolls sideways when they do not fit. Drag an action card by
          its grip to another column (or onto another card to reorder); drag a
          finding onto an action card, or onto a column's free space to start a
          new action there. */}
      <div className={cn('-mx-1 flex gap-3 overflow-x-auto px-1 pb-2', drag ? 'items-stretch' : 'items-start')}>
        {buckets.map((b) => {
          const count = new Set(b.items.flatMap((it) => it.findingIds)).size;
          const timelineId = `roadmap-timeline-${b.priority}`;
          const timelineError = showErrors && !b.timeline.trim();
          const bucketKey = `b:${b.priority}`;
          return (
            <section
              key={b.priority}
              aria-label={b.priority}
              className={cn(
                'surface flex w-[320px] min-w-[320px] flex-1 flex-col overflow-hidden rounded-2xl transition-shadow',
                drag && over === bucketKey && 'ring-2 ring-primary/40',
              )}
            >
              {/* Each column is its own card: colour bar, header, then a light
                  well holding the action cards. */}
              <div className="flex flex-col gap-2.5 border-b border-border px-3 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={cn('rounded-sm px-2 py-0.5 font-display text-sm font-semibold', toneOf(b.priority))}>
                    {b.priority}
                  </span>
                  {isBase(b.priority) ? (
                    <span className="min-w-0 truncate text-[13px] text-muted-foreground">{t.bucketSeverities[b.priority]}</span>
                  ) : locked ? (
                    <span className="min-w-0 truncate text-[13px] font-medium">{b.label}</span>
                  ) : (
                    <input
                      aria-label={t.columnName(b.priority)}
                      value={b.label ?? ''}
                      maxLength={60}
                      placeholder={t.columnNamePlaceholder}
                      onChange={(e) => patchBucket(b.priority, { label: e.target.value })}
                      className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[13px] font-medium placeholder:text-muted-foreground hover:border-input focus-visible:border-input focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  )}
                  <Badge dot={false} className="ml-auto shrink-0">{t.findings(count)}</Badge>
                  {!locked && (
                    <Button aria-label={t.addAction} variant="outline" size="icon-sm" className="shrink-0" onClick={() => addItem(b.priority)}>
                      <Plus aria-hidden="true" />
                    </Button>
                  )}
                  {!locked && !isBase(b.priority) && (
                    <Button
                      aria-label={b.items.length ? t.removeColumnBlocked : t.removeColumn}
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0 text-muted-foreground hover:text-sev-critical"
                      disabled={b.items.length > 0}
                      onClick={() => removeColumn(b.priority)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </div>
                {/* Fix within: its own row under the header, label left, dropdown right. */}
                <div className="-mx-3 flex items-center justify-between gap-3 border-t border-border px-3 pt-2.5">
                  <label htmlFor={timelineId} className="whitespace-nowrap text-[13px] font-medium text-muted-foreground">{t.fixWithin}</label>
                  {locked ? (
                    b.timeline && <span className="text-[13px] font-medium">{b.timeline}</span>
                  ) : (
                    <Select
                      id={timelineId}
                      aria-label={t.timeline(b.priority)}
                      aria-invalid={timelineError}
                      value={b.timeline}
                      onChange={(e) => patchBucket(b.priority, { timeline: e.target.value })}
                      className="h-[32px] w-[150px] flex-none px-2.5 text-[13px]"
                    >
                      {!b.timeline && <option value="">{t.fixWithin}</option>}
                      {timelineOptions(b.timeline).map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>
              </div>
              <div
                className={cn(
                  'flex flex-col gap-3 bg-muted/40 p-2.5 transition-colors',
                  drag && 'flex-1',
                  drag && over === bucketKey && 'bg-muted/80',
                )}
                onDragOver={(e) => {
                  if (!drag || locked) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (over !== bucketKey) setOver(bucketKey);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === bucketKey ? null : o));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!drag) return;
                  if (drag.kind === 'action') moveAction(drag.from, drag.index, b.priority);
                  else dropFinding(drag.from, drag.index, drag.id, b.priority);
                  endDrag();
                }}
              >
              {timelineError && (
                <div role="alert" className="text-xs text-sev-critical">
                  {t.errors.timeline}
                </div>
              )}

              {b.items.length === 0 && locked && (
                <div className="px-1 py-2 text-center text-xs text-muted-foreground">{t.emptyBucket}</div>
              )}

              {b.items.map((it, i) => {
                const textId = `roadmap-action-${b.priority}-${i}`;
                const textError = showErrors && !it.actionText.trim();
                const findingsError = showErrors && it.findingIds.length === 0;
                const cardKey = `a:${b.priority}:${i}`;
                const isSource = drag?.kind === 'action' && drag.from === b.priority && drag.index === i;
                return (
                  <div
                    key={i}
                    draggable={!locked && armed === cardKey}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', cardKey);
                      startDragPreview(e);
                      setDrag({ kind: 'action', from: b.priority, index: i });
                    }}
                    onDragEnd={endDrag}
                    onDragOver={(e) => {
                      if (!drag || locked || isSource) return;
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'move';
                      if (over !== cardKey) setOver(cardKey);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!drag) return;
                      if (drag.kind === 'action') moveAction(drag.from, drag.index, b.priority, i);
                      else dropFinding(drag.from, drag.index, drag.id, b.priority, i);
                      endDrag();
                    }}
                    className={cn(
                      'm-fade-in flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-3 shadow-sm transition-[opacity,box-shadow]',
                      isSource && 'opacity-50',
                      drag && over === cardKey && !isSource && 'ring-2 ring-primary/40',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      {!locked && (
                        <button
                          type="button"
                          aria-hidden="true"
                          data-reveal=""
                          tabIndex={-1}
                          onPointerDown={() => setArmed(cardKey)}
                          className={`${REVEAL_GROUP} -ml-1 flex h-7 min-w-5 shrink-0 cursor-grab items-center justify-center rounded px-0.5 text-[13px] font-medium text-muted-foreground hover:bg-muted active:cursor-grabbing [@media(hover:none)]:hidden`}
                        >
                          <GripDots />
                          <RevealText textClassName="pl-1">{t.dragAction}</RevealText>
                        </button>
                      )}
                      {locked ? (
                        <span className="min-w-0 truncate text-[13px] font-semibold">{it.title?.trim() || t.actionN(i + 1)}</span>
                      ) : (
                        <input
                          aria-label={t.actionName(i + 1)}
                          value={it.title ?? ''}
                          maxLength={120}
                          placeholder={t.actionN(i + 1)}
                          onChange={(e) => patchItem(b.priority, i, { title: e.target.value })}
                          className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-[13px] font-semibold placeholder:font-semibold placeholder:text-muted-foreground hover:border-input focus-visible:border-input focus-visible:bg-card focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        />
                      )}
                      {!locked && (
                        <div className="ml-auto flex items-center gap-1">
                          <Select
                            aria-label={t.moveActionTo(i + 1)}
                            className="h-[30px] w-20 px-2 text-xs"
                            value={b.priority}
                            onChange={(e) => moveAction(b.priority, i, e.target.value as Priority)}
                          >
                            {buckets.map(({ priority: p }) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </Select>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t.removeAction}
                            className="text-muted-foreground hover:text-sev-critical"
                            onClick={() =>
                              it.actionText.trim() || it.findingIds.length > 0
                                ? setRemoving({ bucket: b.priority, item: i })
                                : removeItem(b.priority, i)
                            }
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <Textarea
                      id={textId}
                      rows={3}
                      maxLength={2000}
                      disabled={locked}
                      aria-label={t.actionText}
                      aria-invalid={textError}
                      value={it.actionText}
                      onChange={(e) => patchItem(b.priority, i, { actionText: e.target.value })}
                      placeholder={locked ? undefined : t.actionPlaceholder}
                    />
                    {textError && (
                      <div role="alert" className="-mt-1.5 text-xs text-sev-critical">
                        {t.errors.actionText}
                      </div>
                    )}

                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="text-xs font-medium text-muted-foreground">
                        {t.actionFindings} · {it.findingIds.length}
                      </div>
                      {it.findingIds.map((id) => {
                        const f = findingById.get(id);
                        const findingSource = drag?.kind === 'finding' && drag.id === id;
                        return (
                          <div
                            key={id}
                            draggable={!locked}
                            onDragStart={(e) => {
                              e.stopPropagation();
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', id);
                              startDragPreview(e);
                              setDrag({ kind: 'finding', from: b.priority, index: i, id });
                            }}
                            onDragEnd={endDrag}
                            className={cn(!locked && 'cursor-grab active:cursor-grabbing', findingSource && 'opacity-50')}
                          >
                            <RoadmapCard
                              code={codeOf(id)}
                              title={f ? f.shortTitle || f.title : undefined}
                              severity={snapById.get(id)?.severity}
                              controls={
                                !locked && (
                                  <>
                                    <Select
                                      aria-label={t.moveTo(codeOf(id))}
                                      className="h-[30px] w-20 px-2 text-xs"
                                      value={b.priority}
                                      onChange={(e) => moveFinding(b.priority, i, id, e.target.value as Priority)}
                                    >
                                      {buckets.map(({ priority: p }) => (
                                        <option key={p} value={p}>
                                          {p}
                                        </option>
                                      ))}
                                    </Select>
                                    <Button
                                      variant="ghost"
                                      size="icon-sm"
                                      aria-label={t.unlink(codeOf(id))} label={ui.common.actions.remove}
                                      onClick={() =>
                                        patchItem(b.priority, i, { findingIds: it.findingIds.filter((x) => x !== id) })
                                      }
                                    >
                                      <X aria-hidden="true" />
                                    </Button>
                                  </>
                                )
                              }
                            />
                          </div>
                        );
                      })}
                      {it.findingIds.length === 0 && locked && (
                        <div className="text-xs text-muted-foreground">{t.noFindings}</div>
                      )}
                      {findingsError && (
                        <div role="alert" className="text-xs text-sev-critical">
                          {t.errors.findings}
                        </div>
                      )}
                      {!locked && (
                        <Button aria-label={t.addFinding}
                          variant="ghost"
                          size="icon-sm"
                          className="self-start"
                          onClick={() => setPicker({ bucket: b.priority, item: i })}
                        >
                          <Plus aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Drop space only while something is being dragged. */}
              {!locked && drag && (
                <div
                  aria-hidden="true"
                  className={cn(
                    'm-fade-in flex min-h-[64px] flex-1 items-center justify-center rounded-lg border-2 border-dashed border-input text-[13px] text-muted-foreground',
                    over === bucketKey && 'border-primary/50 bg-card text-foreground',
                  )}
                >
                  {t.dropHere}
                </div>
              )}
              {!locked && !drag && b.items.length === 0 && (
                <div className="px-1 py-2 text-center text-xs text-muted-foreground">{t.emptyBucket}</div>
              )}
              </div>
            </section>
          );
        })}
      </div>

      <FindingPicker
        open={!!picker}
        findings={findings.data ?? []}
        selected={picker ? buckets.find((b) => b.priority === picker.bucket)?.items[picker.item]?.findingIds ?? [] : []}
        onToggle={(id) => {
          if (!picker) return;
          const bucket = buckets.find((b) => b.priority === picker.bucket);
          const cur = bucket?.items[picker.item]?.findingIds ?? [];
          const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
          patchItem(picker.bucket, picker.item, { findingIds: next });
        }}
        onClose={() => setPicker(null)}
      />

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t.removeActionConfirmTitle}
        description={t.removeActionConfirmBody(removingItem?.findingIds.length ?? 0)}
        confirmLabel={t.removeAction}
        cancelLabel={ui.common.actions.cancel}
        onConfirm={() => {
          if (removing) removeItem(removing.bucket, removing.item);
          setRemoving(null);
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t.resetConfirmTitle}
        description={t.resetConfirmBody}
        confirmLabel={t.resetConfirm}
        cancelLabel={ui.common.actions.cancel}
        onConfirm={resetToSuggested}
      />
    </div>
  );
}

function safeParseStringArray(s: string | string[] | null | undefined): string[] {
  if (!s) return [];
  if (Array.isArray(s)) return s;
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
