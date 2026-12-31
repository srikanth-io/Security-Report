import { useKeptDraft } from '../../lib/kept-draft';
import { CorrectionChangesCard } from './correction-changes.card';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Check, Pencil, X, Plus } from '../../components/icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { cn, codeToText } from '../../lib/utils';
import { isLive } from '../../lib/status';
import type { Engagement, FindingListItem, Round } from '../../lib/types';
import { APPROACHES, CLASSIFICATIONS, ENVIRONMENTS } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { DateInput } from '../../components/ui/date-input';
import { Select } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/misc';
import { RoundBadge } from '../../components/status-badge';
import { EmptyState, Field, FieldGrid, Mono, Stack, StatCard } from '../../components/page';
import { useToast } from '../../providers/toast.provider';
import type { MatrixRow, MatrixVM } from '../engagement-matrix.tab';
import type { RoundSnapshot } from './round-dialogs';
import { formatDate } from './format';
import { SecurityMap, type MapEntry } from '../../components/home/security-map';
import { SEVERITY_TOKENS, type ChartSeverity } from '../../components/home/chart-colors';
import { COUNTED_SEVERITIES } from '../../components/home/use-engagement-rows';

type TestCaseLite = { id: string; result: string };

/** Engagement overview (L07): figures, document control, the round timeline. */
export function OverviewTab({
  engagement,
  rounds,
  activeRound,
  onStartRetest,
  onStartCorrection,
  onRoundCreated,
}: {
  engagement: Engagement;
  rounds: Round[];
  activeRound: Round | null;
  onStartRetest: () => void;
  onStartCorrection: () => void;
  onRoundCreated: (roundId: string) => void;
}) {
  const matrixQ = useQuery({
    queryKey: ['matrix', engagement.id],
    queryFn: () => api.get<MatrixVM>(`/engagements/${engagement.id}/getFindingsMatrix`),
    enabled: rounds.length > 0,
  });

  return (
    <Stack>
      {activeRound && <Stats engagement={engagement} round={activeRound} matrix={matrixQ.data} />}
      {activeRound && <FindingsMap engagementId={engagement.id} round={activeRound} />}
      {activeRound?.kind === 'correction' && <CorrectionChangesCard engagementId={engagement.id} round={activeRound} />}
      <div className="flex flex-wrap items-start gap-[var(--section-gap)]">
        <div className="min-w-0 flex-[2_1_480px]">
          <DocumentControl
            engagement={engagement}
            hasIssuedRound={rounds.some((r) => r.status === 'issued')}
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-[var(--section-gap)]">
          <RoundsCard
            engagementId={engagement.id}
            rounds={rounds}
            activeRoundId={activeRound?.id ?? ''}
            matrix={matrixQ.data}
            onStartRetest={onStartRetest}
            onStartCorrection={onStartCorrection}
            onRoundCreated={onRoundCreated}
          />
        </div>
      </div>
    </Stack>
  );
}

/** The round's open findings around the 3D cell; left out while there are none. */
function FindingsMap({ engagementId, round }: { engagementId: string; round: Round }) {
  const m = ui.home.securityMap;
  const { data } = useQuery({
    queryKey: ['snapshots', round.id],
    queryFn: () => api.get<RoundSnapshot[]>(`/rounds/${round.id}/listSnapshots`),
  });
  const entries = useMemo<MapEntry[]>(
    () =>
      (data ?? [])
        .filter((s) => isLive(s.status) && s.severity in SEVERITY_TOKENS)
        .sort((a, b) => b.cvssScore - a.cvssScore)
        .map((s) => ({
          id: s.findingId,
          to: `/engagements/${engagementId}/rounds/${round.id}/findings/${s.findingId}`,
          title: s.finding.title,
          detail: m.findings.detail(s.finding.code, s.cvssScore.toFixed(1)),
          token: SEVERITY_TOKENS[s.severity as ChartSeverity],
          weight: s.cvssScore / 10,
          group: s.finding.owaspTop10 ?? undefined,
          severity: s.severity,
        })),
    [data, engagementId, round.id, m],
  );
  const top = COUNTED_SEVERITIES.find((s) => entries.some((e) => e.severity === s));
  if (!top) return null;
  return (
    <SecurityMap
      scene="cell"
      eyebrow={m.findings.eyebrow(round.label)}
      headline={m.headline(entries.filter((e) => e.severity === top).length, top)}
      body={m.findings.body}
      entries={entries}
    />
  );
}

// ---------------------------------------------------------------- figures

function Stats({ engagement, round, matrix }: { engagement: Engagement; round: Round; matrix?: MatrixVM }) {
  const t = ui.engagement.overview.stats;
  const snapshotsQ = useQuery({
    queryKey: ['snapshots', round.id],
    queryFn: () => api.get<RoundSnapshot[]>(`/rounds/${round.id}/listSnapshots`),
  });
  const findingsQ = useQuery({
    queryKey: ['findings', engagement.id],
    queryFn: () =>
      api.get<Array<FindingListItem & { firstSeenRoundId?: string | null }>>(`/engagements/${engagement.id}/listFindings`),
    enabled: round.kind === 'retest',
  });
  const casesQ = useQuery({
    queryKey: ['test-cases', engagement.id],
    queryFn: () => api.get<TestCaseLite[]>(`/engagements/${engagement.id}/listTestCases`),
  });

  if (snapshotsQ.isLoading) {
    return (
      <div role="status" aria-label={t.loading} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-[var(--section-gap)]">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[106px] rounded-2xl" />
        ))}
      </div>
    );
  }

  const snapshots = snapshotsQ.data ?? [];
  const cards: Array<{ label: string; value: string | number; note?: string }> = [];

  if (snapshotsQ.data) {
    cards.push({ label: t.live, value: snapshots.filter((s) => isLive(s.status)).length, note: t.liveNote(round.label) });
  }

  // Closed so far: findings whose latest status up to this round is Closed.
  if (matrix && matrix.rounds.length > 0) {
    const upTo = matrix.rounds.findIndex((r) => r.id === round.id);
    if (upTo >= 0) {
      const closed = matrix.rows.filter(
        (row) => [...row.cells.slice(0, upTo + 1)].reverse().find((c) => c.status)?.status === 'Closed',
      ).length;
      cards.push({ label: t.closed, value: closed, note: t.closedNote(matrix.rounds[0].label) });
    }
  }

  const cases = casesQ.data ?? [];
  if (cases.length > 0) {
    const run = cases.filter((c) => c.result !== 'not-tested').length;
    cards.push({
      label: t.testCases,
      value: t.testCasesValue(run, cases.length),
      note: t.testCasesNote(Math.round((run / cases.length) * 100)),
    });
  }

  if (round.kind === 'retest' && snapshotsQ.data && findingsQ.data) {
    const firstSeen = new Map(findingsQ.data.map((f) => [f.id, f.firstSeenRoundId]));
    const carried = snapshots.filter((s) => firstSeen.get(s.findingId) !== round.id);
    cards.push({
      label: t.retested(round.label),
      value: carried.length,
      note: t.retestedNote(carried.filter((s) => s.status !== 'Retest Required').length),
    });
  }

  if (cards.length === 0) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-[var(--section-gap)]">
      {cards.map((c) => (
        <StatCard key={c.label} label={c.label} value={c.value} note={c.note} />
      ))}
    </div>
  );
}

// ------------------------------------------------------- document control

type DocForm = {
  title: string;
  preparedBy: string;
  clientReference: string;
  targetName: string;
  platformOperator: string;
  environment: string;
  windowStart: string;
  windowEnd: string;
  classification: string;
  approach: string;
  frameworks: string;
};

const toForm = (e: Engagement): DocForm => ({
  title: e.title ?? '',
  preparedBy: e.preparedBy ?? '',
  clientReference: e.clientReference ?? '',
  targetName: e.targetName ?? '',
  platformOperator: e.platformOperator ?? '',
  environment: e.environment ?? '',
  windowStart: (e.windowStart ?? '').slice(0, 10),
  windowEnd: (e.windowEnd ?? '').slice(0, 10),
  classification: e.classification ?? '',
  approach: e.approach ?? '',
  frameworks: (e.frameworks ?? []).join(', '),
});

/** Keeps a stored value selectable even when it is not one of the presets. */
function withCurrent(options: readonly string[], current: string): string[] {
  return current && !options.includes(current) ? [current, ...options] : [...options];
}

function DocumentControl({
  engagement,
  hasIssuedRound,
}: {
  engagement: Engagement;
  hasIssuedRound: boolean;
}) {
  const t = ui.engagement.overview.doc;
  const labels = ui.engagement.overview;
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<DocForm>(() => toForm(engagement));
  const [errors, setErrors] = useState<Partial<Record<keyof DocForm, string>>>({});

  // Follow the server copy while not editing.
  useEffect(() => {
    if (!editing) setForm(toForm(engagement));
  }, [engagement, editing]);

  useKeptDraft<DocForm | null>({
    key: `engagement:${engagement.id}`,
    value: editing ? form : null,
    restore: (v) => {
      setEditing(!!v);
      setForm(v ?? toForm(engagement));
    },
  });

  const set = (key: keyof DocForm) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const save = useMutation({
    mutationFn: () =>
      api.patch<Engagement>(`/engagements/updateEngagement/${engagement.id}`, {
        title: form.title.trim(),
        preparedBy: form.preparedBy.trim(),
        clientReference: form.clientReference.trim(),
        targetName: form.targetName.trim(),
        platformOperator: form.platformOperator.trim() || undefined,
        environment: form.environment,
        windowStart: form.windowStart || undefined,
        windowEnd: form.windowEnd || undefined,
        classification: form.classification,
        approach: form.approach,
        frameworks: form.frameworks
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', engagement.id] });
      qc.invalidateQueries({ queryKey: ['engagements'] });
      toast.success(t.saved);
      setEditing(false);
    },
    onError: (e) =>
      toast.error(t.saveFailed, codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError)),
  });

  function submit() {
    const next: Partial<Record<keyof DocForm, string>> = {};
    for (const key of ['title', 'preparedBy', 'targetName'] as const) {
      if (!form[key].trim()) next[key] = t.required;
    }
    // The dates may arrive later; once set they can change but not go away.
    for (const key of ['windowStart', 'windowEnd'] as const) {
      if (engagement[key] && !form[key]) next[key] = t.required;
    }
    if (form.windowStart && form.windowEnd && form.windowEnd < form.windowStart) next.windowEnd = t.windowOrder;
    setErrors(next);
    if (Object.keys(next).length === 0) save.mutate();
  }

  function cancel() {
    setEditing(false);
    setErrors({});
    setForm(toForm(engagement));
  }

  const locked = !editing;
  const text = (key: keyof DocForm, label: string, opts: { mono?: boolean; type?: string; hint?: string } = {}) => (
    <Field label={label} htmlFor={`doc-${key}`} error={errors[key]} hint={editing ? opts.hint : undefined}>
      <Input
        id={`doc-${key}`}
        type={opts.type ?? 'text'}
        mono={opts.mono}
        value={form[key]}
        onChange={set(key)}
        disabled={locked}
        aria-invalid={!!errors[key]}
      />
    </Field>
  );
  const dateField = (key: keyof DocForm, label: string) => (
    <Field label={label} htmlFor={`doc-${key}`} error={errors[key]}>
      <DateInput
        id={`doc-${key}`}
        value={form[key]}
        onChange={set(key)}
        disabled={locked}
        aria-invalid={!!errors[key]}
      />
    </Field>
  );
  const select = (key: keyof DocForm, label: string, options: readonly string[], names?: Record<string, string>) => (
    <Field label={label} htmlFor={`doc-${key}`}>
      <Select id={`doc-${key}`} value={form[key]} onChange={set(key)} disabled={locked}>
        {withCurrent(options, form[key]).map((o) => (
          <option key={o} value={o}>
            {names?.[o] ?? o}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <SectionCard
      title={t.title}
      description={t.description}
      action={
        editing ? (
          <div className="flex items-center gap-2">
            <Button aria-label={t.cancel} variant="ghost" size="icon-sm" onClick={cancel} disabled={save.isPending}>
              <X aria-hidden="true" />
            </Button>
            <Button size="icon-sm" aria-label={t.save} onClick={submit} loading={save.isPending}>
              <Check aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="icon-sm" aria-label={t.edit} onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
          </Button>
        )
      }
    >
      {editing && hasIssuedRound && (
        <p className="mb-4 text-xs text-muted-foreground">{t.issuedNote}</p>
      )}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (editing) submit();
        }}
        className="flex flex-col gap-4"
      >
        <FieldGrid>
          {text('title', t.reportTitle)}
          <Field label={t.client} htmlFor="doc-client">
            <Input id="doc-client" value={engagement.client.name} disabled readOnly />
          </Field>
        </FieldGrid>
        <FieldGrid>
          {text('preparedBy', t.preparedBy)}
          {text('clientReference', t.clientReference, { mono: true })}
        </FieldGrid>
        <FieldGrid>
          {text('targetName', t.targetName)}
          {select('environment', t.environment, ENVIRONMENTS, labels.environment)}
        </FieldGrid>
        <FieldGrid>
          {dateField('windowStart', t.windowStart)}
          {dateField('windowEnd', t.windowEnd)}
        </FieldGrid>
        <FieldGrid>
          {select('classification', t.classification, CLASSIFICATIONS)}
          {select('approach', t.approach, APPROACHES, labels.approach)}
        </FieldGrid>
        <FieldGrid>
          {text('frameworks', t.frameworks, { hint: t.frameworksHint })}
          {(editing || form.platformOperator) && text('platformOperator', t.platformOperator)}
        </FieldGrid>
      </form>
    </SectionCard>
  );
}

// ------------------------------------------------------------ rounds card

function summarise(round: Round, index: number, rows: MatrixRow[]): string {
  const t = ui.engagement.overview.rounds;
  if (round.kind === 'correction') return t.correction;
  const present = rows.filter((row) => row.cells[index]?.status);
  if (round.kind === 'initial') return t.initial(present.length);

  const added = present.filter((row) => row.firstSeenRoundLabel === round.label).length;
  const status = (row: MatrixRow) => row.cells[index]?.status;
  const closed = present.filter((row) => status(row) === 'Closed').length;
  const failed = present.filter((row) => status(row) === 'Retest Failed').length;
  const reopened = present.filter(
    (row) =>
      isLive(status(row) ?? '') &&
      [...row.cells.slice(0, index)].reverse().find((c) => c.status)?.status === 'Closed',
  ).length;

  const results = [closed && t.closed(closed), failed && t.failed(failed), reopened && t.reopened(reopened)].filter(
    Boolean,
  );
  return [
    [t.retested(present.length - added), results.join(', ')].filter(Boolean).join(' · '),
    added > 0 && t.added(added),
  ]
    .filter(Boolean)
    .join(' · ');
}

function RoundsCard({
  engagementId,
  rounds,
  activeRoundId,
  matrix,
  onStartRetest,
  onStartCorrection,
  onRoundCreated,
}: {
  engagementId: string;
  rounds: Round[];
  activeRoundId: string;
  matrix?: MatrixVM;
  onStartRetest: () => void;
  onStartCorrection: () => void;
  onRoundCreated: (roundId: string) => void;
}) {
  const t = ui.engagement.overview.rounds;
  const qc = useQueryClient();
  const toast = useToast();
  const sorted = useMemo(() => [...rounds].sort((a, b) => b.seq - a.seq), [rounds]);
  const draft = rounds.find((r) => r.status === 'draft');
  const hasIssued = rounds.some((r) => r.status === 'issued');
  const blocked = !!draft || !hasIssued;

  const createFirst = useMutation({
    mutationFn: () =>
      api.post<{ id: string; label: string }>(`/engagements/${engagementId}/createRound`, { kind: 'initial' }),
    onSuccess: (round) => {
      qc.invalidateQueries({ queryKey: ['rounds', engagementId] });
      toast.success(t.created(round.label));
      onRoundCreated(round.id);
    },
    onError: (e) =>
      toast.error(t.createFailed, codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError)),
  });

  if (rounds.length === 0) {
    return (
      <SectionCard title={t.title} description={t.description}>
        <EmptyState
          title={t.emptyTitle}
          body={t.emptyBody}
          actions={
            <Button size="icon" aria-label={t.createFirst} onClick={() => createFirst.mutate()} loading={createFirst.isPending}>
              <Plus aria-hidden="true" />
            </Button>
          }
        />
      </SectionCard>
    );
  }

  return (
    <SectionCard
      title={t.title}
      description={t.description}
      action={
        <div className="flex items-center gap-2">
          <Button size="icon-sm" aria-label={t.startRetest} onClick={onStartRetest} disabled={blocked}>
            <RefreshCw aria-hidden="true" />
          </Button>
          <Button size="icon-sm" aria-label={t.startCorrection} variant="outline" onClick={onStartCorrection} disabled={blocked}>
            <Plus aria-hidden="true" />
          </Button>
        </div>
      }
    >
      <ol className="m-0 list-none p-0">
        {sorted.map((r) => {
          const index = matrix?.rounds.findIndex((m) => m.id === r.id) ?? -1;
          const summary = matrix && index >= 0 ? summarise(r, index, matrix.rows) : '';
          const date =
            r.status === 'issued'
              ? r.issuedAt && t.issuedOn(formatDate(r.issuedAt))
              : r.reportDate && t.reportDate(formatDate(r.reportDate));
          return (
            <li key={r.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-[5px] h-3 w-3 rounded-full border-2',
                    r.id === activeRoundId ? 'border-primary bg-primary' : 'border-muted-foreground bg-background',
                  )}
                />
                <span aria-hidden="true" className="w-0.5 flex-1 bg-border" />
              </div>
              <div className="flex-1 pb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Mono>{r.label}</Mono>
                  <RoundBadge status={r.status} />
                  {date && <span className="text-xs text-muted-foreground">{date}</span>}
                </div>
                {summary && <div className="text-[13px] text-muted-foreground">{summary}</div>}
                {r.testedAppVersion && (
                  <div className="text-[13px] text-muted-foreground">{t.build(r.testedAppVersion)}</div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {blocked && (
        <div className="text-xs text-muted-foreground">{draft ? t.draftHint(draft.label) : t.notIssuedHint}</div>
      )}
    </SectionCard>
  );
}
