import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import type { FindingListItem } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { useToast } from '../providers/toast.provider';

type Priority = 'P0' | 'P1' | 'P2';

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

const DEFAULT_BUCKETS: RoadmapBucket[] = [
  { priority: 'P0', timeline: '7 days', items: [] },
  { priority: 'P1', timeline: '30 days', items: [] },
  { priority: 'P2', timeline: '90 days', items: [] },
];

const PRIORITY_LABEL: Record<Priority, string> = {
  P0: 'P0 — Immediate',
  P1: 'P1 — Short-term',
  P2: 'P2 — Long-term',
};

const PRIORITY_COLOR: Record<Priority, string> = {
  P0: 'border-sev-critical/40 bg-sev-critical/5',
  P1: 'border-sev-medium/40 bg-sev-medium/5',
  P2: 'border-sev-low/40 bg-sev-low/5',
};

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
  const { push } = useToast();

  const round = useQuery({
    queryKey: ['round', roundId],
    queryFn: () => api.get<RoundWithRoadmap>(`/rounds/${roundId}`),
  });

  const findings = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/findings`),
  });

  const [buckets, setBuckets] = useState<RoadmapBucket[]>(DEFAULT_BUCKETS);
  const [picker, setPicker] = useState<{ bucket: Priority; item: number } | null>(null);

  // Hydrate from server once. If the round carries no buckets, we keep the
  // DEFAULT ones so the user sees a workable board rather than an empty
  // state — Save writes whatever is currently on screen.
  useEffect(() => {
    if (!round.data) return;
    const server = round.data.roadmapBuckets ?? [];
    const base: RoadmapBucket[] = ['P0', 'P1', 'P2'].map((p) => {
      const found = server.find((b) => b.priority === p);
      return {
        priority: p as Priority,
        timeline: found?.timeline ?? DEFAULT_BUCKETS.find((d) => d.priority === p)!.timeline,
        items: (found?.items ?? []).map((it) => ({
          findingIds: safeParseStringArray(it.findingIds),
          actionText: it.actionText,
          order: it.order,
        })),
      };
    });
    setBuckets(base);
  }, [round.data]);

  const findingByCode = useMemo(() => {
    const m = new Map<string, FindingListItem>();
    for (const f of findings.data ?? []) m.set(f.id, f);
    return m;
  }, [findings.data]);

  const save = useMutation({
    mutationFn: () => api.put(`/rounds/${roundId}/roadmap`, {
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
      push({ title: 'Roadmap saved' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Save failed', description: codeToText(code), variant: 'destructive' });
    },
  });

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

  if (round.isLoading) return <p className="text-sm text-muted-foreground p-8">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Every live finding must sit in exactly one bucket before the round can be issued.
        </p>
        <Button onClick={() => save.mutate()} disabled={locked || save.isPending}>
          <Save className="h-4 w-4 mr-2" />
          {save.isPending ? 'Saving…' : 'Save roadmap'}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {buckets.map((b) => (
          <Card key={b.priority} className={cn('border-l-4', PRIORITY_COLOR[b.priority])}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">{PRIORITY_LABEL[b.priority]}</CardTitle>
                <Input
                  value={b.timeline}
                  disabled={locked}
                  onChange={(e) => patchBucket(b.priority, { timeline: e.target.value })}
                  className="w-28 h-8 text-xs"
                  placeholder="7 days"
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {b.items.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">
                  No actions in this bucket.
                </p>
              )}
              {b.items.map((it, i) => (
                <div key={i} className="rounded-md border bg-background p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <Textarea
                      rows={2}
                      disabled={locked}
                      value={it.actionText}
                      onChange={(e) => patchItem(b.priority, i, { actionText: e.target.value })}
                      placeholder="Action, in imperative voice."
                      className="text-sm"
                    />
                    {!locked && (
                      <Button variant="ghost" size="icon" onClick={() => removeItem(b.priority, i)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 items-center">
                    {it.findingIds.map((id) => {
                      const f = findingByCode.get(id);
                      return (
                        <span key={id} className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-xs font-mono">
                          {f?.code ?? id.slice(0, 6)}
                          {!locked && (
                            <button
                              type="button"
                              onClick={() => patchItem(b.priority, i, { findingIds: it.findingIds.filter((x) => x !== id) })}
                              className="opacity-70 hover:opacity-100"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                    {!locked && (
                      <Button variant="ghost" size="sm" onClick={() => setPicker({ bucket: b.priority, item: i })}>
                        <Plus className="h-3 w-3 mr-1" /> Add finding
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {!locked && (
                <Button variant="outline" size="sm" onClick={() => addItem(b.priority)}>
                  <Plus className="h-3 w-3 mr-1" /> Add action
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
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
    </div>
  );
}

function FindingPicker({
  open,
  findings,
  selected,
  onToggle,
  onClose,
}: {
  open: boolean;
  findings: FindingListItem[];
  selected: string[];
  onToggle: (id: string) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  if (!open) return null;
  const filtered = findings.filter((f) => {
    const s = search.toLowerCase();
    return !s || f.code.toLowerCase().includes(s) || f.title.toLowerCase().includes(s);
  });

  // Simple right-side drawer, built from plain elements to avoid a new Radix
  // dependency for one case. Click the overlay or Done to close.
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden />
      <div className="relative h-full w-full max-w-md bg-background border-l shadow-lg flex flex-col">
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h3 className="font-display text-lg font-semibold">Link findings</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{selected.length} selected</p>
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Done</Button>
        </div>
        <div className="p-4 border-b">
          <Input placeholder="Search by code or title" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex-1 overflow-y-auto divide-y">
          {filtered.map((f) => {
            const on = selected.includes(f.id);
            return (
              <label key={f.id} className="flex items-start gap-3 p-3 cursor-pointer hover:bg-muted/50">
                <input type="checkbox" checked={on} onChange={() => onToggle(f.id)} className="mt-1" />
                <div className="min-w-0">
                  <div className="text-xs font-mono text-muted-foreground">{f.code}</div>
                  <div className="text-sm font-medium truncate">{f.shortTitle ?? f.title}</div>
                  {f.owaspTop10 && <div className="text-xs text-muted-foreground truncate">{f.owaspTop10}</div>}
                </div>
              </label>
            );
          })}
        </div>
      </div>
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
