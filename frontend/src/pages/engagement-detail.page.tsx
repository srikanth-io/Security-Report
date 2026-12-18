import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, Lock, Plus, RefreshCw } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import type { Engagement, FindingListItem, Round } from '../lib/types';
import { OWASP_TOP_10_2025 } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';
import { useToast } from '../providers/toast.provider';
import { NarrativeTab } from './round-narrative.tab';
import { RoadmapTab } from './round-roadmap.tab';
import { IssueTab } from './round-issue.tab';
import { MatrixTab } from './engagement-matrix.tab';
import { CompareTab } from './engagement-compare.tab';
import { ScopeTab } from './engagement-scope.tab';
import { CoverageTab } from './engagement-coverage.tab';

export function EngagementDetailPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <Navigate to="/engagements" replace />;
  return <EngagementDetail engagementId={id} />;
}

function EngagementDetail({ engagementId }: { engagementId: string }) {
  const engagement = useQuery({
    queryKey: ['engagement', engagementId],
    queryFn: () => api.get<Engagement>(`/engagements/${engagementId}`),
  });

  const rounds = useQuery({
    queryKey: ['rounds', engagementId],
    queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/rounds`),
  });

  const [roundId, setRoundId] = useState<string>('');
  const [retestOpen, setRetestOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);

  const hasDraft = useMemo(
    () => (rounds.data ?? []).some((r) => r.status === 'draft'),
    [rounds.data],
  );
  const hasIssued = useMemo(
    () => (rounds.data ?? []).some((r) => r.status === 'issued'),
    [rounds.data],
  );

  // Auto-select the latest round once loaded. Draft preferred so the editor
  // lands on a round that accepts writes; falls back to most recent otherwise.
  useEffect(() => {
    if (!rounds.data || roundId) return;
    const sorted = [...rounds.data].sort((a, b) => b.seq - a.seq);
    const draft = sorted.find((r) => r.status === 'draft');
    setRoundId(draft?.id ?? sorted[0]?.id ?? '');
  }, [rounds.data, roundId]);

  const activeRound = useMemo(
    () => rounds.data?.find((r) => r.id === roundId) ?? null,
    [rounds.data, roundId],
  );

  return (
    <div className="p-8 space-y-6">
      <header>
        <Link to="/engagements" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft className="h-3 w-3" /> Engagements
        </Link>
        <div className="flex items-center justify-between mt-1">
          <div>
            <h1 className="font-display text-3xl font-semibold">
              {engagement.data?.title ?? 'Loading…'}
            </h1>
            <p className="text-muted-foreground mt-1">
              {engagement.data?.client.name} · {engagement.data?.targetName}
              <span className="text-xs text-muted-foreground mx-2">·</span>
              <span className="text-xs">{engagement.data?.environment}</span>
            </p>
          </div>
          {activeRound && (
            <div className="flex items-center gap-3">
              <Label className="text-xs text-muted-foreground">Round</Label>
              <Select
                value={roundId}
                onChange={(e) => setRoundId(e.target.value)}
                className="w-40"
              >
                {rounds.data?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} {r.status === 'issued' ? '(issued)' : '(draft)'}
                  </option>
                ))}
              </Select>
              {activeRound.status === 'issued' && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Lock className="h-3 w-3" /> Read-only
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetestOpen(true)}
                disabled={hasDraft || !hasIssued}
                title={
                  hasDraft
                    ? 'A draft round already exists — issue or discard it first.'
                    : !hasIssued
                    ? 'Issue the initial round before starting a retest.'
                    : ''
                }
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Start retest
              </Button>
              {activeRound.status === 'issued' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCorrectionOpen(true)}
                  disabled={hasDraft}
                  title={
                    hasDraft
                      ? 'A draft round already exists — issue or discard it first.'
                      : `Fix writing errors in ${activeRound.label} without re-testing.`
                  }
                >
                  <Edit3 className="h-3.5 w-3.5 mr-1.5" />
                  Correct this round
                </Button>
              )}
            </div>
          )}
        </div>
      </header>

      {activeRound && (
        <Tabs defaultValue="findings">
          <TabsList>
            <TabsTrigger value="findings">Findings</TabsTrigger>
            <TabsTrigger value="narrative">Narrative</TabsTrigger>
            <TabsTrigger value="roadmap">Roadmap</TabsTrigger>
            <TabsTrigger value="issue">Preview &amp; issue</TabsTrigger>
            <TabsTrigger value="scope">Scope</TabsTrigger>
            <TabsTrigger value="coverage">Coverage</TabsTrigger>
            <TabsTrigger value="matrix">Status matrix</TabsTrigger>
            <TabsTrigger value="compare">Compare</TabsTrigger>
          </TabsList>
          <TabsContent value="findings">
            <FindingsPanel
              engagementId={engagementId}
              roundId={activeRound.id}
              roundLocked={activeRound.status === 'issued'}
            />
          </TabsContent>
          <TabsContent value="narrative">
            <NarrativeTab roundId={activeRound.id} locked={activeRound.status === 'issued'} />
          </TabsContent>
          <TabsContent value="roadmap">
            <RoadmapTab
              engagementId={engagementId}
              roundId={activeRound.id}
              locked={activeRound.status === 'issued'}
            />
          </TabsContent>
          <TabsContent value="issue">
            <IssueTab
              roundId={activeRound.id}
              roundLabel={activeRound.label}
              roundStatus={activeRound.status}
              pdfSha256={activeRound.pdfSha256 ?? null}
            />
          </TabsContent>
          <TabsContent value="scope">
            <ScopeTab engagementId={engagementId} />
          </TabsContent>
          <TabsContent value="coverage">
            <CoverageTab engagementId={engagementId} />
          </TabsContent>
          <TabsContent value="matrix">
            <MatrixTab engagementId={engagementId} />
          </TabsContent>
          <TabsContent value="compare">
            <CompareTab engagementId={engagementId} />
          </TabsContent>
        </Tabs>
      )}
      {!activeRound && !rounds.isLoading && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <p className="text-sm">No rounds yet — create the first round from the API for now.</p>
          </CardContent>
        </Card>
      )}

      <StartRetestDialog
        open={retestOpen}
        engagementId={engagementId}
        onClose={() => setRetestOpen(false)}
        onCreated={(newRoundId) => setRoundId(newRoundId)}
      />

      <StartCorrectionDialog
        open={correctionOpen}
        engagementId={engagementId}
        sourceLabel={activeRound?.label ?? ''}
        onClose={() => setCorrectionOpen(false)}
        onCreated={(newRoundId) => setRoundId(newRoundId)}
      />
    </div>
  );
}

function StartCorrectionDialog({
  open,
  engagementId,
  sourceLabel,
  onClose,
  onCreated,
}: {
  open: boolean;
  engagementId: string;
  sourceLabel: string;
  onClose: () => void;
  onCreated: (roundId: string) => void;
}) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [reportDate, setReportDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReportDate(new Date().toISOString().slice(0, 10));
      setNotes('');
      setErr(null);
    }
  }, [open]);

  const create = useMutation({
    mutationFn: () =>
      api.post<{ id: string; label: string }>(`/engagements/${engagementId}/rounds`, {
        kind: 'correction',
        reportDate: reportDate || undefined,
        notes: notes || undefined,
      }),
    onSuccess: (round) => {
      qc.invalidateQueries({ queryKey: ['rounds', engagementId] });
      push({
        title: 'Correction round created',
        description: `${round.label} is now the active draft — every snapshot, the narrative, and the roadmap were copied from ${sourceLabel}.`,
      });
      onCreated(round.id);
      onClose();
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      setErr(codeToText(code, 'Couldn’t start the correction.'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Correct {sourceLabel}</DialogTitle>
          <DialogDescription>
            A correction round fixes writing errors in {sourceLabel} without re-testing. A new
            draft is created with the <strong>same findings, narrative and roadmap</strong>; the
            original {sourceLabel} stays available, unchanged. Edit the text in the editor, then
            issue the correction as its own version.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="sc-date">Report date</Label>
            <Input
              id="sc-date"
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Appears in the document-control version-history table for the corrected version.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sc-notes">What are you fixing? (optional)</Label>
            <Input
              id="sc-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. corrected date range in executive summary"
              maxLength={2000}
            />
          </div>
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create correction'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StartRetestDialog({
  open,
  engagementId,
  onClose,
  onCreated,
}: {
  open: boolean;
  engagementId: string;
  onClose: () => void;
  onCreated: (roundId: string) => void;
}) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [testedAppVersion, setTestedAppVersion] = useState('');
  const [reportDate, setReportDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTestedAppVersion('');
      setReportDate(new Date().toISOString().slice(0, 10));
      setNotes('');
      setErr(null);
    }
  }, [open]);

  const create = useMutation({
    mutationFn: () =>
      api.post<{ id: string; label: string }>(`/engagements/${engagementId}/rounds`, {
        kind: 'retest',
        testedAppVersion: testedAppVersion || undefined,
        reportDate: reportDate || undefined,
        notes: notes || undefined,
      }),
    onSuccess: (round) => {
      qc.invalidateQueries({ queryKey: ['rounds', engagementId] });
      push({ title: 'Retest round created', description: `${round.label} is now the active draft.` });
      onCreated(round.id);
      onClose();
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      setErr(codeToText(code, 'Couldn’t start the retest.'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start retest</DialogTitle>
          <DialogDescription>
            A new draft round is created and every live snapshot from the latest round is carried
            forward with status <strong>Retest Required</strong>. Previous evidence becomes
            before-evidence; new uploads default to after.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="sr-build">Tested build version</Label>
            <Input
              id="sr-build"
              value={testedAppVersion}
              onChange={(e) => setTestedAppVersion(e.target.value)}
              placeholder="v2.3.1"
              maxLength={64}
            />
            <p className="text-xs text-muted-foreground">
              Shown in the document-control version-history table.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sr-date">Report date</Label>
            <Input
              id="sr-date"
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sr-notes">Notes (optional)</Label>
            <Input
              id="sr-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Scope or timing notes for this retest"
              maxLength={2000}
            />
          </div>
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Start retest'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FindingsPanel({
  engagementId,
  roundId,
  roundLocked,
}: {
  engagementId: string;
  roundId: string;
  roundLocked: boolean;
}) {
  const [addOpen, setAddOpen] = useState(false);

  const list = useQuery({
    queryKey: ['findings', engagementId, roundId],
    queryFn: async () => {
      const [findings, snapshots] = await Promise.all([
        api.get<FindingListItem[]>(`/engagements/${engagementId}/findings`),
        api.get<Array<{ findingId: string; status: string; severity: string; cvssScore: number; cvssVector: string }>>(`/rounds/${roundId}/snapshots`),
      ]);
      const byFinding = new Map(snapshots.map((s) => [s.findingId, s]));
      return findings.map((f) => ({
        ...f,
        snapshot: byFinding.get(f.id) ?? null,
      }));
    },
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-xl">Findings</CardTitle>
          <Button onClick={() => setAddOpen(true)} disabled={roundLocked}>
            <Plus className="h-4 w-4 mr-2" />
            New finding
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {list.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {list.data?.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">
            No findings in this engagement yet.
          </p>
        )}
        {list.data && list.data.length > 0 && (
          <div className="divide-y">
            {list.data.map((f) => (
              <div key={f.id} className="py-3 grid grid-cols-[auto_1fr_auto] items-center gap-4">
                <span className="font-mono text-xs text-muted-foreground w-16">{f.code}</span>
                <div>
                  <Link
                    to={`/engagements/${engagementId}/rounds/${roundId}/findings/${f.id}`}
                    className="font-medium hover:text-primary"
                  >
                    {f.shortTitle ?? f.title}
                  </Link>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {f.owaspTop10 ?? <em>no OWASP category</em>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {f.snapshot ? (
                    <>
                      <StatusBadge status={f.snapshot.status} />
                      <SeverityBadge severity={f.snapshot.severity} className={cn('font-mono', getSeverityClass(f.snapshot.severity))} />
                      <span className="text-xs font-mono text-muted-foreground w-10 text-right">
                        {f.snapshot.cvssScore.toFixed(1)}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">Not in this round</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <AddFindingDialog
        open={addOpen}
        engagementId={engagementId}
        roundId={roundId}
        onClose={() => setAddOpen(false)}
      />
    </Card>
  );
}

function getSeverityClass(severity: string): string {
  switch (severity) {
    case 'Critical': return 'bg-sev-critical text-white';
    case 'High': return 'bg-sev-high text-white';
    case 'Medium': return 'bg-sev-medium text-black';
    case 'Low': return 'bg-sev-low text-black';
    case 'Informational': return 'bg-sev-info text-black';
    default: return '';
  }
}

function AddFindingDialog({
  open,
  engagementId,
  roundId,
  onClose,
}: {
  open: boolean;
  engagementId: string;
  roundId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [title, setTitle] = useState('');
  const [shortTitle, setShortTitle] = useState('');
  const [owaspTop10, setOwaspTop10] = useState<string>(OWASP_TOP_10_2025[0]);
  const [affectedAsset, setAffectedAsset] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(''); setShortTitle(''); setErr(null); setAffectedAsset('');
      setOwaspTop10(OWASP_TOP_10_2025[0]);
    }
  }, [open]);

  const create = useMutation({
    mutationFn: () => api.post<{ id: string }>(`/engagements/${engagementId}/findings`, {
      title, shortTitle: shortTitle || undefined, owaspTop10, affectedAsset: affectedAsset || undefined,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['findings', engagementId, roundId] });
      push({ title: 'Finding created' });
      onClose();
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      setErr(codeToText(code, 'Couldn’t create the finding.'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New finding</DialogTitle>
          <DialogDescription>
            A code is assigned automatically. You can flesh out description, steps and evidence in the editor.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="nf-title">Title</Label>
            <Input id="nf-title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} placeholder="Cross-tenant data read" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="nf-short">Short title (for tables)</Label>
            <Input id="nf-short" value={shortTitle} onChange={(e) => setShortTitle(e.target.value)} placeholder="Tenant leak" />
          </div>
          <div className="space-y-2">
            <Label>OWASP Top 10</Label>
            <Select value={owaspTop10} onChange={(e) => setOwaspTop10(e.target.value)}>
              {OWASP_TOP_10_2025.map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="nf-asset">Affected asset</Label>
            <Input id="nf-asset" value={affectedAsset} onChange={(e) => setAffectedAsset(e.target.value)} placeholder="GET /api/v2/..." className="font-mono text-xs" />
          </div>
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
