import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X, Check, RefreshCw } from '../components/icons';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import type { FindingListItem } from '../lib/types';
import { isLive } from '../lib/status';
import { Alert } from '../components/ui/alert';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { Tooltip } from '../components/ui/tooltip';
import { ErrorState, LockedBanner, PageHeader } from '../components/page';
import { PageLoader } from '../components/math-loader';
import { RoadmapCard } from '../components/finding/roadmap-card';
import { FindingPicker } from '../components/finding/finding-picker';
import { useToast } from '../providers/toast.provider';

type Priority = 'P0' | 'P1' | 'P2';
const PRIORITIES: Priority[] = ['P0', 'P1', 'P2'];

// Tinted bucket label: P0 urgent, P1 soon, P2 later (same tones as severity badges).
const PRIORITY_TONE: Record<Priority, string> = {
  P0: 'bg-sev-critical/13 text-sev-critical',
  P1: 'bg-sev-medium/13 text-sev-medium',
  P2: 'bg-sev-low/13 text-sev-low',
};

type RoadmapItem = {
  findingIds: string[];
  actionText: string;
  order: number;
};

type RoadmapBucket = {
  priority: Priority;
  timeline: string;
  items: RoadmapItem[];
};

type ServerRoadmapItem = {
  id: string;
  order: number;
  actionText: string;
  findingIds: string; // JSON-encoded string[] from SQLite
};

type ServerRoadmapBucket = {
  id: string;
  priority: Priority;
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
    queryKey: ['round-snapshots', roundId],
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
    setBuckets(
      PRIORITIES.map((p) => {
        const found = server.find((b) => b.priority === p);
        return {
          priority: p,
          timeline: found?.timeline ?? DEFAULT_BUCKETS.find((d) => d.priority === p)!.timeline,
          items: (found?.items ?? []).map((it) => ({
            findingIds: safeParseStringArray(it.findingIds),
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
          timeline: b.timeline,
          items: b.items.map((it, i) => ({
            findingIds: it.findingIds,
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

  function patchBucket(priority: Priority, patch: Partial<RoadmapBucket>) {
    setBuckets((prev) => prev.map((b) => (b.priority === priority ? { ...b, ...patch } : b)));
  }

  function addItem(priority: Priority) {
    patchBucket(priority, {
      items: [
        ...(buckets.find((b) => b.priority === priority)?.items ?? []),
        { findingIds: [], actionText: '', order: 0 },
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
    <div className="flex min-w-0 flex-col gap-4">
      {locked && <LockedBanner>{t.lockedBanner}</LockedBanner>}

      <PageHeader
        size="sm"
        title={t.title}
        subtitle={locked ? undefined : t.subtitle}
        actions={
          !locked && (
            <>
              {(snaps.data ?? []).some((s) => isLive(s.status)) && (
                <Button aria-label={t.reset} variant="outline" size="icon-sm" onClick={() => setConfirmReset(true)}>
                  <RefreshCw aria-hidden="true" />
                </Button>
              )}
              <Button size="icon-sm" aria-label={t.save} loading={save.isPending} onClick={onSave}>
                <Check aria-hidden="true" />
              </Button>
            </>
          )
        }
      />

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

      {/* items-start: each bucket is as tall as its own content; columns share
          the width and wrap below 300px each. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-4">
        {buckets.map((b) => {
          const count = new Set(b.items.flatMap((it) => it.findingIds)).size;
          const timelineId = `roadmap-timeline-${b.priority}`;
          const timelineError = showErrors && !b.timeline.trim();
          return (
            <section
              key={b.priority}
              aria-label={b.priority}
              className="surface flex min-w-0 flex-col gap-3 rounded-2xl bg-card p-card"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={cn(
                    'rounded-sm px-2.5 py-0.5 font-display text-sm font-semibold',
                    PRIORITY_TONE[b.priority],
                  )}
                >
                  {b.priority}
                </span>
                {locked ? (
                  b.timeline && <Badge dot={false}>{b.timeline}</Badge>
                ) : (
                  <Input
                    id={timelineId}
                    aria-label={t.timeline(b.priority)}
                    aria-invalid={timelineError}
                    value={b.timeline}
                    maxLength={64}
                    onChange={(e) => patchBucket(b.priority, { timeline: e.target.value })}
                    className="h-[30px] w-28 px-2.5 text-xs"
                    placeholder={t.timelinePlaceholder}
                  />
                )}
                <span className="text-xs text-muted-foreground">{t.findings(count)}</span>
              </div>
              {timelineError && (
                <div role="alert" className="text-xs text-sev-critical">
                  {t.errors.timeline}
                </div>
              )}

              {b.items.length === 0 && (
                <div className="px-1 py-3 text-center text-xs text-muted-foreground">{t.emptyBucket}</div>
              )}

              {b.items.map((it, i) => {
                const textId = `roadmap-action-${b.priority}-${i}`;
                const textError = showErrors && !it.actionText.trim();
                const findingsError = showErrors && it.findingIds.length === 0;
                return (
                  <div
                    key={i}
                    className="m-fade-in flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-muted/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t.actionN(i + 1)}
                      </span>
                      {!locked && (
                        <Tooltip label={t.removeAction}>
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
                        </Tooltip>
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
                      className="bg-card"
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
                        return (
                          <RoadmapCard
                            key={id}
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
                                    {PRIORITIES.map((p) => (
                                      <option key={p} value={p}>
                                        {p}
                                      </option>
                                    ))}
                                  </Select>
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={t.unlink(codeOf(id))}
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

              {!locked && (
                <div>
                  <Button aria-label={t.addAction} variant="outline" size="icon-sm" onClick={() => addItem(b.priority)}>
                    <Plus aria-hidden="true" />
                  </Button>
                </div>
              )}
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
