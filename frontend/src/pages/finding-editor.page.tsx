import { useKeptDraft } from '../lib/kept-draft';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Check, Eye } from '../components/icons';
import { isValidVector } from '@security-report/shared';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Engagement, Round } from '../lib/types';
import { FINDING_STATUSES, OWASP_TOP_10_2025 } from '../lib/types';
import { statusLabel } from '../lib/status';
import { Card, SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { ErrorState, Field, FieldGrid, LockedBanner, Mono, Page } from '../components/page';
import { PageLoader } from '../components/math-loader';
import { EngagementHeader, engagementTabHref } from '../components/engagement-header';
import { CvssCalculator } from '../components/cvss-calculator';
import { LinkedFindingsCard } from '../components/finding/linked-findings-card';
import { HistoryStrip, type HistoryEntry } from '../components/history-strip';
import { formatDayMonth, formatTime } from '../components/finding/format';
import { useToast } from '../providers/toast.provider';
import { DeleteFindingButton } from './finding/delete-finding';
import { DetailsTab } from './finding/details-tab';
import { StepsTab } from './finding/steps-tab';
import { EvidenceTab } from './finding/evidence-tab';
import { RemediationTab } from './finding/remediation-tab';
import { useEvidence } from './finding/use-evidence';
import {
  parseCwe,
  toDraft,
  type Draft,
  type DraftErrors,
  type FindingDetail,
  type HistoryRow,
  type RawSnapshot,
} from './finding/types';

export function FindingEditorPage() {
  const { engagementId, roundId, findingId } = useParams<{ engagementId: string; roundId: string; findingId: string }>();
  if (!engagementId || !roundId || !findingId) return <Navigate to="/engagements" replace />;
  // Keyed so the local draft never leaks from one finding or round to another.
  return (
    <FindingEditor
      key={`${roundId}:${findingId}`}
      engagementId={engagementId}
      roundId={roundId}
      findingId={findingId}
    />
  );
}

type TabKey = 'details' | 'steps' | 'evidence' | 'remediation';

function FindingEditor({ engagementId, roundId, findingId }: { engagementId: string; roundId: string; findingId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const t = ui.finding;
  const findingsHref = engagementTabHref(engagementId, 'findings', roundId);

  // Five sources: the snapshot for this round, the finding's identity, its
  // status history, and the engagement + rounds for the shared header and
  // the draft-vs-issued lock. The API does not nest them, so stitch here.
  const [snapQ, findingQ, historyQ, roundsQ, engagementQ] = useQueries({
    queries: [
      {
        queryKey: ['snapshot-raw', roundId, findingId],
        queryFn: () => api.get<RawSnapshot>(`/rounds/${roundId}/getRoundFinding/${findingId}`),
      },
      {
        queryKey: ['finding', findingId],
        queryFn: () => api.get<FindingDetail>(`/findings/getFinding/${findingId}`),
      },
      {
        queryKey: ['finding-history', findingId],
        queryFn: () => api.get<HistoryRow[]>(`/findings/getFindingHistory/${findingId}`),
      },
      {
        queryKey: ['rounds', engagementId],
        queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/listRounds`),
      },
      {
        queryKey: ['engagement', engagementId],
        queryFn: () => api.get<Engagement>(`/engagements/getEngagement/${engagementId}`),
      },
    ],
  });

  const round = roundsQ.data?.find((r) => r.id === roundId);
  const locked = round?.status === 'issued';

  // Local draft so several fields across tabs are saved with one Save. It
  // is filled once from the server and is not replaced by later refetches
  // (an evidence upload re-reads the snapshot; typed text must survive it).
  const [draft, setDraft] = useState<Draft | null>(null);
  const baseline = useRef<string>('');
  useEffect(() => {
    if (draft || !snapQ.data || !findingQ.data) return;
    const first = toDraft(snapQ.data, findingQ.data);
    baseline.current = JSON.stringify(first);
    setDraft(first);
  }, [draft, snapQ.data, findingQ.data]);

  const [tab, setTab] = useState<TabKey>('details');
  const [errors, setErrors] = useState<DraftErrors>({});
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const kept = useKeptDraft({ key: `finding:${roundId}:${findingId}`, ready: !!draft && !!round && !locked, value: draft, restore: setDraft });
  const dirty = !!draft && JSON.stringify(draft) !== baseline.current;

  function set(patch: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...patch } : d));
  }

  function refreshSnapshot() {
    qc.invalidateQueries({ queryKey: ['snapshot-raw', roundId, findingId] });
  }
  const ev = useEvidence({ roundId, findingId, snapshotId: snapQ.data?.id, onChanged: refreshSnapshot });

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const was = JSON.parse(baseline.current) as Draft;
      // Identity fields live on the finding, not the snapshot. An emptied
      // optional field is sent as '' so it is cleared; an untouched empty
      // one is left out.
      const opt = (next: string, prev: string) => next.trim() || (prev ? '' : undefined);
      const identityChanged =
        d.title !== was.title ||
        d.shortTitle !== was.shortTitle ||
        d.affectedAsset !== was.affectedAsset ||
        d.owaspTop10 !== was.owaspTop10 ||
        d.owaspApi !== was.owaspApi ||
        d.cwe !== was.cwe ||
        d.closureCriterion !== was.closureCriterion;
      if (identityChanged) {
        await api.patch(`/findings/updateFinding/${findingId}`, {
          title: d.title.trim(),
          shortTitle: opt(d.shortTitle, was.shortTitle),
          affectedAsset: opt(d.affectedAsset, was.affectedAsset),
          owaspTop10: opt(d.owaspTop10, was.owaspTop10),
          owaspApi: opt(d.owaspApi, was.owaspApi),
          cweIds: parseCwe(d.cwe),
          closureCriterion: opt(d.closureCriterion, was.closureCriterion),
        });
      }
      await api.put(`/rounds/${roundId}/updateRoundFinding/${findingId}`, {
        status: d.status,
        cvssVector: d.cvssVector,
        description: d.description.filter((p) => p.trim().length > 0),
        impact: d.impact.filter((p) => p.trim().length > 0),
        expectedResult: d.expectedResult || undefined,
        actualResult: d.actualResult || undefined,
        roundNote: d.roundNote || undefined,
        steps: d.steps.map((s, i) => ({
          order: i + 1,
          text: s.text,
          command: s.command || undefined,
        })),
        remediation: d.remediation.map((r, i) => ({
          order: i + 1,
          priority: r.priority,
          text: r.text,
        })),
      });
      return d;
    },
    onSuccess: (d) => {
      baseline.current = JSON.stringify(d);
      kept.saved(d);
      setSavedAt(new Date());
      refreshSnapshot();
      qc.invalidateQueries({ queryKey: ['findings', engagementId] });
      qc.invalidateQueries({ queryKey: ['finding', findingId] });
      qc.invalidateQueries({ queryKey: ['finding-history', findingId] });
      toast.success(t.editor.toast.saved);
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      // The identity PATCH may have gone through before the snapshot PUT failed.
      qc.invalidateQueries({ queryKey: ['finding', findingId] });
      toast.error(t.editor.toast.saveFailed, codeToText(code, t.editor.toast.saveFailedBody));
    },
  });

  function onSave() {
    if (!draft) return;
    const v = t.editor.validation;
    const next: DraftErrors = {};
    if (!draft.title.trim()) next.title = v.title;
    if (!draft.description.some((p) => p.trim())) next.description = v.description;
    if (!isValidVector(draft.cvssVector)) next.cvss = v.cvss;
    if (draft.steps.some((s) => !s.text.trim())) next.steps = v.step;
    if (draft.remediation.some((r) => !r.text.trim())) next.remediation = v.remediation;
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    save.mutate(draft);
  }

  const history = useMemo<HistoryEntry[]>(() => {
    const rows = historyQ.data ?? [];
    const dates = new Map((roundsQ.data ?? []).map((r) => [r.id, r.issuedAt ?? r.reportDate]));
    return rows.map((h, i) => ({
      roundId: h.round.id,
      label: h.round.label,
      date: formatDayMonth(dates.get(h.round.id)) || undefined,
      // The current round shows what is on screen, saved or not.
      status: h.round.id === roundId && draft ? draft.status : h.status,
      reopened: i > 0 && rows[i - 1].status === 'Closed' && h.status === 'Confirmed',
      current: h.round.id === roundId,
      to: h.round.id === roundId ? undefined : `/engagements/${engagementId}/rounds/${h.round.id}/findings/${findingId}`,
    }));
  }, [historyQ.data, roundsQ.data, roundId, draft, engagementId, findingId]);

  const crumbs = [
    ui.common.crumbs.engagements,
    { label: engagementQ.data?.title ?? '', to: `/engagements/${engagementId}` },
    { label: ui.common.crumbs.findings, to: findingsHref },
    findingQ.data?.code ?? '',
  ];
  const back = { to: findingsHref, label: ui.common.back.findings };
  const header = engagementQ.data && roundsQ.data && (
    <EngagementHeader
      engagementId={engagementId}
      title={engagementQ.data.title}
      meta={[engagementQ.data.client?.name, engagementQ.data.clientReference, engagementQ.data.environment]}
      client={engagementQ.data.client}
      rounds={roundsQ.data}
      roundId={roundId}
      activeTab="findings"
    />
  );

  const queries = [snapQ, findingQ, historyQ, roundsQ, engagementQ];
  if (queries.some((q) => q.isError) || (roundsQ.data && !round)) {
    return (
      <Page back={back} crumbs={crumbs} header={header}>
        <ErrorState message={t.editor.loadFailed} onRetry={() => queries.forEach((q) => q.refetch())} />
      </Page>
    );
  }
  if (!draft || !round || !findingQ.data || !snapQ.data) {
    return (
      <Page back={back} crumbs={crumbs} header={header}>
        <PageLoader label={t.editor.loading} />
      </Page>
    );
  }

  const code = findingQ.data.code;
  const evidence = snapQ.data.evidence ?? [];
  const currentSeq = historyQ.data?.find((h) => h.round.id === roundId)?.round.seq ?? round.seq;
  const earlierRounds = (historyQ.data ?? []).filter((h) => h.round.seq < currentSeq);
  const inIssuedRound = (historyQ.data ?? []).some((h) => h.round.status === 'issued');
  const tabProps = { draft, set, locked, errors };
  const errorList = Object.values(errors);

  const statusOptions: string[] = (FINDING_STATUSES as readonly string[]).includes(draft.status)
    ? [...FINDING_STATUSES]
    : [draft.status, ...FINDING_STATUSES];
  const owaspOptions = !draft.owaspTop10 || OWASP_TOP_10_2025.includes(draft.owaspTop10)
    ? OWASP_TOP_10_2025
    : [draft.owaspTop10, ...OWASP_TOP_10_2025];
  const showMapping = !locked || !!draft.owaspTop10 || !!draft.owaspApi || !!draft.cwe;

  return (
    <Page back={back} crumbs={crumbs} header={header}>
      {locked && <LockedBanner>{t.editor.lockedBanner(round.label)}</LockedBanner>}

      <div className="flex flex-wrap items-start gap-[var(--section-gap)]">
        {/* Left: title, tabs, tab body */}
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-[var(--section-gap)]">
          {errorList.length > 0 && (
            <Alert variant="error" title={t.editor.validation.summary}>
              <ul className="m-0 list-disc pl-4">
                {errorList.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Alert>
          )}

          <SectionCard
            title={<Mono>{code}</Mono>}
            action={
              <div className="flex flex-wrap items-center gap-2">
                {!locked && dirty && <span className="text-xs text-muted-foreground">{t.editor.unsaved}</span>}
                {!locked && !dirty && savedAt && (
                  <span className="text-xs text-muted-foreground">{t.editor.saved(formatTime(savedAt))}</span>
                )}
                <Button aria-label={t.editor.previewInReport} asChild variant="outline" size="icon-sm">
                  <Link to={engagementTabHref(engagementId, 'preview', roundId)}><Eye aria-hidden="true" /></Link>
                </Button>
                {historyQ.data && !locked && !inIssuedRound && (
                  <DeleteFindingButton
                    finding={findingQ.data}
                    engagementId={engagementId}
                    backTo={findingsHref}
                    onDeleted={() => kept.saved(draft)}
                  />
                )}
                {!locked && (
                  <Button size="icon-sm" aria-label={t.editor.save} loading={save.isPending} onClick={onSave}>
                    <Check aria-hidden="true" />
                  </Button>
                )}
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <Field label={t.identity.title} htmlFor="finding-title" error={errors.title}>
                <Input
                  id="finding-title"
                  maxLength={200}
                  disabled={locked}
                  value={draft.title}
                  aria-invalid={!!errors.title}
                  onChange={(e) => set({ title: e.target.value })}
                />
              </Field>
              {(!locked || !!draft.shortTitle || !!draft.affectedAsset) && (
                <FieldGrid>
                  {(!locked || !!draft.shortTitle) && (
                    <Field label={t.identity.shortTitle} htmlFor="finding-short-title">
                      <Input
                        id="finding-short-title"
                        maxLength={80}
                        disabled={locked}
                        value={draft.shortTitle}
                        onChange={(e) => set({ shortTitle: e.target.value })}
                      />
                    </Field>
                  )}
                  {(!locked || !!draft.affectedAsset) && (
                    <Field label={t.identity.affectedAsset} htmlFor="finding-asset">
                      <Input
                        id="finding-asset"
                        maxLength={400}
                        disabled={locked}
                        placeholder={t.identity.affectedAssetPlaceholder}
                        value={draft.affectedAsset}
                        onChange={(e) => set({ affectedAsset: e.target.value })}
                      />
                    </Field>
                  )}
                </FieldGrid>
              )}
            </div>
          </SectionCard>

          <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="flex min-w-0 flex-col">
            <div>
              <TabsList aria-label={t.editor.tabsLabel}>
                <TabsTrigger value="details">{t.editor.tabs.details}</TabsTrigger>
                <TabsTrigger value="steps">{t.editor.tabs.steps}</TabsTrigger>
                <TabsTrigger value="evidence">{t.editor.tabs.evidence(evidence.length)}</TabsTrigger>
                <TabsTrigger value="remediation">{t.editor.tabs.remediation(draft.remediation.length)}</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="details" className="flex flex-col gap-[var(--section-gap)]">
              <DetailsTab {...tabProps} />
            </TabsContent>
            <TabsContent value="steps" className="flex flex-col gap-[var(--section-gap)]">
              <StepsTab
                {...tabProps}
                roundLabel={round.label}
                evidence={evidence}
                uploadingName={ev.uploadingName}
                onUpload={ev.uploadFiles}
                onOpenEvidence={() => setTab('evidence')}
              />
            </TabsContent>
            <TabsContent value="evidence" className="flex flex-col gap-[var(--section-gap)]">
              <EvidenceTab
                findingId={findingId}
                findingCode={code}
                roundLabel={round.label}
                evidence={evidence}
                earlierRounds={earlierRounds}
                locked={locked}
                ev={ev}
              />
            </TabsContent>
            <TabsContent value="remediation" className="flex flex-col gap-[var(--section-gap)]">
              <RemediationTab {...tabProps} />
            </TabsContent>
          </Tabs>
        </div>

        {/* Right: status, scoring, mapping, linked findings, history */}
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-[var(--section-gap)]">
          <Card className="flex flex-col gap-3 p-card">
            <Field
              label={t.status.label(round.label)}
              htmlFor="finding-status"
              hint={locked ? undefined : t.status.hint}
            >
              <Select
                id="finding-status"
                value={draft.status}
                disabled={locked}
                onChange={(e) => set({ status: e.target.value })}
              >
                {statusOptions.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </Select>
            </Field>
            {(!locked || !!draft.roundNote) && (
              <Field label={t.status.note(round.label)} htmlFor="finding-round-note">
                <Textarea
                  id="finding-round-note"
                  rows={2}
                  disabled={locked}
                  placeholder={t.status.notePlaceholder}
                  value={draft.roundNote}
                  onChange={(e) => set({ roundNote: e.target.value })}
                />
              </Field>
            )}
          </Card>

          <CvssCalculator
            value={draft.cvssVector}
            onChange={(v) => set({ cvssVector: v })}
            disabled={locked}
            error={errors.cvss}
          />

          {showMapping && (
            <SectionCard title={t.mapping.title}>
              <div className="flex min-w-0 flex-col gap-3">
                {(!locked || !!draft.owaspTop10) && (
                  <Field label={t.mapping.owaspTop10} htmlFor="finding-owasp">
                    <Select
                      id="finding-owasp"
                      value={draft.owaspTop10}
                      disabled={locked}
                      onChange={(e) => set({ owaspTop10: e.target.value })}
                    >
                      <option value="">{t.mapping.none}</option>
                      {owaspOptions.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                {(!locked || !!draft.owaspApi) && (
                  <Field label={t.mapping.owaspApi} htmlFor="finding-owasp-api">
                    <Input
                      id="finding-owasp-api"
                      maxLength={32}
                      disabled={locked}
                      placeholder={t.mapping.owaspApiPlaceholder}
                      value={draft.owaspApi}
                      onChange={(e) => set({ owaspApi: e.target.value })}
                    />
                  </Field>
                )}
                {(!locked || !!draft.cwe) && (
                  <Field label={t.mapping.cwe} htmlFor="finding-cwe" hint={locked ? undefined : t.mapping.cweHint}>
                    <Input
                      id="finding-cwe"
                      mono
                      disabled={locked}
                      placeholder={t.mapping.cwePlaceholder}
                      value={draft.cwe}
                      onChange={(e) => set({ cwe: e.target.value })}
                    />
                  </Field>
                )}
              </div>
            </SectionCard>
          )}

          <LinkedFindingsCard engagementId={engagementId} roundId={roundId} finding={findingQ.data} locked={!!locked} />

          {history.length > 0 && (
            <SectionCard title={t.history.title} description={t.history.description}>
              <HistoryStrip entries={history} />
            </SectionCard>
          )}
        </div>
      </div>
    </Page>
  );
}
