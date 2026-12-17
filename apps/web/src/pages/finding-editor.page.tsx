import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Lock, Plus, Save, Trash2, Upload } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import type { EvidenceRow, FindingListItem, RemediationItem, Round, Snapshot, Step } from '../lib/types';
import { FINDING_STATUSES, REMEDIATION_PRIORITIES } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { StatusBadge } from '../components/status-badge';
import { CvssInput } from '../components/cvss-input';
import { ArrayEditor } from '../components/array-editor';
import { useToast } from '../providers/toast.provider';

// Snapshot payload as the API returns it today (no nested finding / round).
type RawSnapshot = Omit<Snapshot, 'finding' | 'round'>;

export function FindingEditorPage() {
  const { engagementId, roundId, findingId } = useParams<{ engagementId: string; roundId: string; findingId: string }>();
  if (!engagementId || !roundId || !findingId) return <Navigate to="/engagements" replace />;
  return <FindingEditor engagementId={engagementId} roundId={roundId} findingId={findingId} />;
}

function FindingEditor({ engagementId, roundId, findingId }: { engagementId: string; roundId: string; findingId: string }) {
  const qc = useQueryClient();
  const { push } = useToast();

  // Three sources: the snapshot's own payload, the parent finding (for title /
  // code / asset), and the round (for its draft-vs-issued lock). Backend
  // doesn't nest them on the snapshot response, so stitch here.
  const [snapQ, roundsQ, findingsQ] = useQueries({
    queries: [
      {
        queryKey: ['snapshot-raw', roundId, findingId],
        queryFn: () => api.get<RawSnapshot>(`/rounds/${roundId}/findings/${findingId}`),
      },
      {
        queryKey: ['rounds', engagementId],
        queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/rounds`),
      },
      {
        queryKey: ['findings', engagementId],
        queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/findings`),
      },
    ],
  });

  const snapshot = useMemo<Snapshot | null>(() => {
    if (!snapQ.data || !roundsQ.data || !findingsQ.data) return null;
    const round = roundsQ.data.find((r) => r.id === roundId);
    const finding = findingsQ.data.find((f) => f.id === findingId);
    if (!round || !finding) return null;
    return {
      ...snapQ.data,
      finding: {
        id: finding.id,
        code: finding.code,
        title: finding.title,
        shortTitle: finding.shortTitle,
        owaspTop10: finding.owaspTop10,
        affectedAsset: finding.affectedAsset ?? null,
      },
      round: { id: round.id, label: round.label, status: round.status },
    };
  }, [snapQ.data, roundsQ.data, findingsQ.data, roundId, findingId]);

  // Local draft so the user can edit multiple fields across tabs and hit
  // Save once. React-query cache stays authoritative; we only write back on
  // save-success.
  const [draft, setDraft] = useState<Snapshot | null>(null);

  useEffect(() => {
    if (snapshot) setDraft(snapshot);
  }, [snapshot]);

  const locked = draft?.round.status === 'issued';

  const save = useMutation({
    mutationFn: async () => {
      if (!draft) return;
      return api.put(`/rounds/${roundId}/findings/${findingId}`, {
        status: draft.status,
        cvssVector: draft.cvssVector,
        description: draft.description.filter((p) => p.trim().length > 0),
        impact: draft.impact.filter((p) => p.trim().length > 0),
        expectedResult: draft.expectedResult || undefined,
        actualResult: draft.actualResult || undefined,
        roundNote: draft.roundNote || undefined,
        steps: draft.steps.map((s, i) => ({
          order: i + 1,
          text: s.text,
          command: s.command || undefined,
        })),
        remediation: draft.remediation.map((r, i) => ({
          order: i + 1,
          priority: r.priority,
          text: r.text,
        })),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['snapshot-raw', roundId, findingId] });
      qc.invalidateQueries({ queryKey: ['findings', engagementId, roundId] });
      push({ title: 'Snapshot saved' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      const text = codeToText(code, 'Couldn’t save the snapshot.');
      push({ title: 'Save failed', description: text, variant: 'destructive' });
    },
  });

  if (snapQ.isLoading || roundsQ.isLoading || findingsQ.isLoading || !draft) {
    return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
  }
  if (snapQ.isError || roundsQ.isError || findingsQ.isError) {
    return <div className="p-8 text-sm text-destructive">Couldn’t load this snapshot.</div>;
  }

  return (
    <div className="p-8 space-y-6 max-w-5xl">
      <header>
        <Link to={`/engagements/${engagementId}`} className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft className="h-3 w-3" /> Back to engagement
        </Link>
        <div className="flex items-center justify-between mt-1 gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-muted-foreground">{draft.finding.code}</span>
              <StatusBadge status={draft.status} />
              <span className="text-xs text-muted-foreground">Round {draft.round.label}</span>
              {locked && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Lock className="h-3 w-3" /> Read-only
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-semibold mt-1 truncate">{draft.finding.title}</h1>
            {draft.finding.affectedAsset && (
              <p className="text-xs font-mono text-muted-foreground mt-1 truncate">{draft.finding.affectedAsset}</p>
            )}
          </div>
          <Button disabled={locked || save.isPending} onClick={() => save.mutate()}>
            <Save className="h-4 w-4 mr-2" />
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </header>

      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="evidence">Evidence ({draft.evidence.length})</TabsTrigger>
          <TabsTrigger value="remediation">Remediation ({draft.remediation.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <DetailsTab draft={draft} setDraft={setDraft} locked={!!locked} />
        </TabsContent>
        <TabsContent value="evidence">
          <EvidenceTab
            snapshotId={snapshotKey(draft)}
            evidence={draft.evidence}
            onChanged={() => qc.invalidateQueries({ queryKey: ['snapshot-raw', roundId, findingId] })}
            locked={!!locked}
          />
        </TabsContent>
        <TabsContent value="remediation">
          <RemediationTab
            items={draft.remediation}
            onChange={(next) => setDraft({ ...draft, remediation: next })}
            locked={!!locked}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function snapshotKey(s: Snapshot): string {
  // The evidence endpoint POSTs to /snapshots/:id/evidence, where :id is the
  // FindingSnapshot row id. Historical note: the loader currently returns
  // findingId + roundId rather than the snapshot's own id as `id`. If the
  // backend starts returning `id`, swap this to `s.id`.
  // For now the server accepts either the composite path /rounds/:r/findings/:f
  // or a snapshot-id endpoint — the upload controller uses the latter and
  // we don't have the id client-side. Workaround: use the snapshot create
  // alternative (POST to /rounds/:r/findings/:f/evidence) if provided; else
  // fetch /rounds/:r/snapshots and resolve the id from the pair.
  return `${s.roundId}:${s.findingId}`;
}

function DetailsTab({
  draft,
  setDraft,
  locked,
}: {
  draft: Snapshot;
  setDraft: (next: Snapshot) => void;
  locked: boolean;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-lg">Narrative</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Description</Label>
            <ArrayEditor
              value={draft.description}
              onChange={(v) => setDraft({ ...draft, description: v })}
              disabled={locked}
              placeholder="What the issue is, where you observed it."
            />
          </div>
          <div className="space-y-2">
            <Label>Business impact</Label>
            <ArrayEditor
              value={draft.impact}
              onChange={(v) => setDraft({ ...draft, impact: v })}
              disabled={locked}
              placeholder="What an attacker can do and the downstream consequence."
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="exp">Expected result</Label>
              <Textarea id="exp" rows={3} disabled={locked} value={draft.expectedResult ?? ''} onChange={(e) => setDraft({ ...draft, expectedResult: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="act">Actual result</Label>
              <Textarea id="act" rows={3} disabled={locked} value={draft.actualResult ?? ''} onChange={(e) => setDraft({ ...draft, actualResult: e.target.value })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Steps to reproduce</Label>
            <StepsEditor steps={draft.steps} onChange={(next) => setDraft({ ...draft, steps: next })} locked={locked} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rnote">Round note (optional)</Label>
            <Textarea id="rnote" rows={2} disabled={locked} value={draft.roundNote ?? ''} onChange={(e) => setDraft({ ...draft, roundNote: e.target.value })} placeholder="Shown in the finding header for this round only." />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">Status & scoring</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                disabled={locked}
              >
                {FINDING_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
              <p className="text-xs text-muted-foreground">
                Transitions the API refuses return <code className="font-mono">FINDING_STATUS_TRANSITION_NOT_ALLOWED</code>.
              </p>
            </div>
            <CvssInput
              value={draft.cvssVector}
              onChange={(v) => setDraft({ ...draft, cvssVector: v })}
              disabled={locked}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StepsEditor({ steps, onChange, locked }: { steps: Step[]; onChange: (next: Step[]) => void; locked: boolean }) {
  const rows = steps.length ? steps : [{ order: 1, text: '', command: '' }];
  function update(i: number, patch: Partial<Step>) {
    const list = [...rows];
    list[i] = { ...list[i], ...patch };
    onChange(list);
  }
  function add() { onChange([...rows, { order: rows.length + 1, text: '', command: '' }]); }
  function remove(i: number) {
    const list = rows.filter((_, j) => j !== i);
    onChange(list.length ? list : [{ order: 1, text: '', command: '' }]);
  }
  return (
    <div className="space-y-3">
      {rows.map((s, i) => (
        <div key={i} className="grid grid-cols-[2rem_1fr_auto] gap-2 items-start">
          <div className="pt-2 text-xs text-muted-foreground font-mono">{i + 1}.</div>
          <div className="space-y-1.5">
            <Textarea
              rows={2}
              disabled={locked}
              value={s.text}
              placeholder="What the tester does"
              onChange={(e) => update(i, { text: e.target.value })}
            />
            <Input
              disabled={locked}
              value={s.command ?? ''}
              placeholder="Optional command or request (prints as monospace)"
              className="font-mono text-xs"
              onChange={(e) => update(i, { command: e.target.value })}
            />
          </div>
          {!locked && (
            <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      ))}
      {!locked && (
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <Plus className="h-3 w-3 mr-1" /> Add step
        </Button>
      )}
    </div>
  );
}

function EvidenceTab({
  snapshotId,
  evidence,
  onChanged,
  locked,
}: {
  snapshotId: string;
  evidence: EvidenceRow[];
  onChanged: () => void;
  locked: boolean;
}) {
  const { push } = useToast();
  const [caption, setCaption] = useState('');
  const [phase, setPhase] = useState<'before' | 'after'>('after');
  const [file, setFile] = useState<File | null>(null);

  // The API needs the numeric snapshot id, which the loader doesn't return.
  // Resolve it on demand from /rounds/:roundId/snapshots.
  const [roundIdFromKey, findingIdFromKey] = useMemo(() => {
    const parts = snapshotId.split(':');
    return [parts[0], parts[1]] as const;
  }, [snapshotId]);

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new ApiError('EVIDENCE_NO_FILE', 400);
      const snaps = await api.get<Array<{ id: string; findingId: string }>>(`/rounds/${roundIdFromKey}/snapshots`);
      const row = snaps.find((s) => s.findingId === findingIdFromKey);
      if (!row) throw new ApiError('SNAPSHOT_NOT_FOUND', 404);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('caption', caption || file.name);
      fd.append('phase', phase);
      return api.upload(`/snapshots/${row.id}/evidence`, fd);
    },
    onSuccess: () => {
      push({ title: 'Evidence uploaded' });
      setCaption(''); setFile(null);
      onChanged();
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Upload failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const updateRow = useMutation({
    mutationFn: (v: { id: string; caption?: string; phase?: 'before' | 'after' }) =>
      api.patch(`/evidence/${v.id}`, { caption: v.caption, phase: v.phase }),
    onSuccess: onChanged,
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Couldn’t update evidence', description: codeToText(code), variant: 'destructive' });
    },
  });

  const del = useMutation({
    mutationFn: (id: string) => api.del(`/evidence/${id}`),
    onSuccess: () => { push({ title: 'Evidence removed' }); onChanged(); },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Delete failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  return (
    <div className="space-y-6">
      {!locked && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Upload</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_auto] gap-3">
              <Input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption (printed under the figure)" />
              <Select value={phase} onChange={(e) => setPhase(e.target.value as 'before' | 'after')} className="w-32">
                <option value="before">Before</option>
                <option value="after">After</option>
              </Select>
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf,video/mp4"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="file:mr-3 file:border-0 file:bg-muted file:px-3 file:py-1 file:text-xs"
              />
            </div>
            <Button disabled={!file || upload.isPending} onClick={() => upload.mutate()}>
              <Upload className="h-4 w-4 mr-2" />
              {upload.isPending ? 'Uploading…' : 'Upload evidence'}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-lg">On record</CardTitle></CardHeader>
        <CardContent>
          {evidence.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">No evidence on this snapshot yet.</p>
          )}
          {evidence.length > 0 && (
            <div className="divide-y">
              {evidence.map((e) => (
                <div key={e.id} className="py-3 grid grid-cols-[auto_1fr_auto_auto] gap-3 items-center">
                  <span className={cn(
                    'text-[10px] uppercase font-mono px-2 py-0.5 rounded',
                    e.phase === 'before' ? 'bg-muted text-foreground' : 'bg-primary/10 text-primary',
                  )}>
                    {e.phase}
                  </span>
                  <Input
                    defaultValue={e.caption}
                    disabled={locked}
                    onBlur={(ev) => ev.target.value !== e.caption && updateRow.mutate({ id: e.id, caption: ev.target.value })}
                    className="text-sm"
                  />
                  <Select
                    defaultValue={e.phase}
                    disabled={locked}
                    onChange={(ev) => updateRow.mutate({ id: e.id, phase: ev.target.value as 'before' | 'after' })}
                    className="w-28"
                  >
                    <option value="before">before</option>
                    <option value="after">after</option>
                  </Select>
                  <div className="flex items-center gap-1">
                    <Button asChild variant="ghost" size="sm">
                      <a href={`/api/evidence/${e.id}/file`} target="_blank" rel="noopener noreferrer">View</a>
                    </Button>
                    {!locked && (
                      <Button variant="ghost" size="icon" onClick={() => del.mutate(e.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RemediationTab({
  items,
  onChange,
  locked,
}: {
  items: RemediationItem[];
  onChange: (next: RemediationItem[]) => void;
  locked: boolean;
}) {
  const rows = items.length ? items : [];
  function update(i: number, patch: Partial<RemediationItem>) {
    const list = [...rows];
    list[i] = { ...list[i], ...patch };
    onChange(list);
  }
  function add() {
    onChange([...rows, { order: rows.length + 1, priority: 'immediate', text: '' }]);
  }
  function remove(i: number) {
    onChange(rows.filter((_, j) => j !== i));
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Remediation actions</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">
            No remediation actions yet. Add one below — required to issue a round.
          </p>
        )}
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[2rem_8rem_1fr_auto] gap-2 items-start">
            <div className="pt-2 text-xs text-muted-foreground font-mono">{i + 1}.</div>
            <Select
              value={r.priority}
              disabled={locked}
              onChange={(e) => update(i, { priority: e.target.value as RemediationItem['priority'] })}
            >
              {REMEDIATION_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
            <Textarea
              rows={2}
              disabled={locked}
              value={r.text}
              onChange={(e) => update(i, { text: e.target.value })}
              placeholder="What to do, in imperative voice."
            />
            {!locked && (
              <Button type="button" variant="ghost" size="icon" onClick={() => remove(i)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
        ))}
        {!locked && (
          <Button type="button" variant="outline" size="sm" onClick={add}>
            <Plus className="h-3 w-3 mr-1" /> Add remediation
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
