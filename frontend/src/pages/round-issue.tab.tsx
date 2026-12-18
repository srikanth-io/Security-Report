import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, Download, ExternalLink, RefreshCcw, Send } from 'lucide-react';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { isLive } from '../lib/status';
import { Card, SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { TableSkeleton } from '../components/ui/misc';
import { KeyValueList, Mono } from '../components/page';
import { JobLoader } from '../components/math-loader';
import { engagementTabHref } from '../components/engagement-header';
import { CheckRow } from '../components/finding/check-row';
import { baseName, formatDateTime, shortHash } from '../components/finding/format';
import { useToast } from '../providers/toast.provider';

type ValidationItem = {
  code: string;
  entity?: string;
  entityId?: string;
  childId?: string;
  label?: string | null;
};

type ValidationResponse = {
  blocking: ValidationItem[];
  warnings: ValidationItem[];
};

type IssuedRound = {
  id: string;
  status: 'draft' | 'issued';
  label: string;
  issuedAt: string | null;
  pdfPath: string | null;
  pdfSha256: string | null;
};

type RoundDetail = IssuedRound & { engagement?: { id: string; title: string } };

/**
 * Preview + issue flow for a round (L17, L17a). One column runs the
 * validator and, when there are zero blockers, lets the tester issue the
 * round behind a confirmation, because issuing is irreversible. The other
 * renders the HTML preview in a sandboxed iframe (same-origin to the SPA,
 * so the session cookie flows; the backend's CSP keeps the content inert).
 */
export function IssueTab({
  roundId,
  roundLabel,
  roundStatus,
  pdfSha256,
}: {
  roundId: string;
  roundLabel: string;
  roundStatus: 'draft' | 'issued';
  pdfSha256: string | null;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const t = ui.finding.issue;
  const [result, setResult] = useState<ValidationResponse | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // The preview endpoint is same-origin to the SPA via the Vite proxy,
  // so the HttpOnly session cookie goes with the iframe request. The
  // proxied response carries the backend's CSP so even malicious finding
  // text can't execute. A cache-busting token prevents the browser from
  // serving the stale HTML after Save writes update the DB.
  const [previewKey, setPreviewKey] = useState(0);
  const previewUrl = useMemo(
    () => `/api/rounds/${roundId}/getReportHtml?v=${previewKey}`,
    [roundId, previewKey],
  );
  const pdfUrl = `/api/rounds/${roundId}/getReportPdf`;
  const locked = roundStatus === 'issued';

  // Engagement id (for the "Open …" links on a check) and, once issued,
  // the stored file and issue time.
  const round = useQuery({
    queryKey: ['round', roundId],
    queryFn: () => api.get<RoundDetail>(`/rounds/getRound/${roundId}`),
  });
  const engagementId = round.data?.engagement?.id;

  const snaps = useQuery({
    queryKey: ['round-snapshots', roundId],
    queryFn: () => api.get<Array<{ findingId: string; status: string }>>(`/rounds/${roundId}/listSnapshots`),
    enabled: locked,
  });

  const validate = useMutation({
    mutationFn: () => api.post<ValidationResponse>(`/rounds/${roundId}/validateRound`, {}),
    // The outcome is a state that stays on the page (the checks card and
    // the alert in the issue card), so no toast on success.
    onSuccess: (data) => setResult(data),
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      toast.error(t.toast.validateFailed, codeToText(code, ui.common.state.genericError));
    },
  });

  // Run the checks when a draft round opens, so the list is there without a click.
  const runValidate = validate.mutate;
  useEffect(() => {
    setResult(null);
    if (!locked) runValidate();
  }, [roundId, locked, runValidate]);

  const issue = useMutation({
    mutationFn: () => api.post<IssuedRound>(`/rounds/${roundId}/issueRound`, {}),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['round', roundId] });
      qc.invalidateQueries({ queryKey: ['rounds'] });
      toast.success(t.toast.issued, t.toast.issuedBody(data.label, data.pdfSha256?.slice(0, 12) ?? ''));
      // force the preview iframe to reload against the now-issued endpoint
      setPreviewKey((n) => n + 1);
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      if (code === 'ROUND_HAS_BLOCKING_ISSUES' && e instanceof ApiError && e.detail) {
        const d = e.detail as Partial<ValidationResponse>;
        if (Array.isArray(d.blocking) && Array.isArray(d.warnings)) {
          setResult({ blocking: d.blocking, warnings: d.warnings });
        }
      }
      toast.error(t.toast.issueFailed, codeToText(code, ui.common.state.genericError));
    },
  });

  const canIssue = !locked && result !== null && result.blocking.length === 0 && !issue.isPending;

  /** Second line of a check: its kind, then what it points at. */
  function detailOf(item: ValidationItem, kind: 'blocking' | 'warning'): string {
    const kindText = kind === 'blocking' ? t.blocking : t.warning;
    let detail = item.label ?? '';
    if (item.code === 'NARRATIVE_INCOMPLETE' || item.code === 'ENGAGEMENT_COVER_INCOMPLETE') {
      // The label is a list of field keys; show their names, never the keys.
      const sections = ui.finding.narrative.sections as Record<string, { label: string }>;
      const cover = t.coverFields as Record<string, string>;
      const names = (item.label ?? '')
        .split(',')
        .map((k) => sections[k.trim()]?.label ?? cover[k.trim()])
        .filter(Boolean);
      detail = names.length ? t.missing(names.join(', ')) : '';
    }
    return detail ? t.kindWith(kindText, detail) : kindText;
  }

  /** Where a check sends the tester to fix it. */
  function actionOf(item: ValidationItem) {
    if (!engagementId) return null;
    let to: string | null = null;
    let label = '';
    if (item.code === 'FINDING_NOT_IN_ROADMAP') {
      to = engagementTabHref(engagementId, 'roadmap', roundId);
      label = t.openRoadmap;
    } else if (item.entity === 'finding' && item.entityId) {
      to = `/engagements/${engagementId}/rounds/${roundId}/findings/${item.entityId}`;
      label = item.label ? t.open(item.label.split(' ')[0]) : ui.common.actions.open;
    } else if (item.code === 'NARRATIVE_INCOMPLETE') {
      to = engagementTabHref(engagementId, 'narrative', roundId);
      label = t.openNarrative;
    } else if (item.code === 'ENGAGEMENT_COVER_INCOMPLETE') {
      to = engagementTabHref(engagementId, 'overview', roundId);
      label = t.openOverview;
    } else if (item.code === 'FAILED_TEST_CASE_NO_FINDING') {
      to = engagementTabHref(engagementId, 'coverage', roundId);
      label = t.openCoverage;
    }
    if (!to) return null;
    return (
      <Button asChild variant="outline" size="sm">
        <Link to={to}>{label}</Link>
      </Button>
    );
  }

  const preview = (
    <Card className="min-w-0 p-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="m-0 font-display text-[17px] font-semibold tracking-[-0.01em]">{t.previewTitle}</h3>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => setPreviewKey((n) => n + 1)}>
            <RefreshCcw aria-hidden="true" />
            {t.refresh}
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={previewUrl} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" />
              {t.openNewTab}
            </a>
          </Button>
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-muted p-3">
        <iframe
          key={previewKey}
          src={previewUrl}
          title={t.previewFrame(roundLabel)}
          // Same-origin needed for the session cookie; sandbox restricts the
          // preview from running scripts even though the backend already
          // disables them server-side.
          sandbox="allow-same-origin"
          className="h-[800px] w-full rounded-sm border-0 bg-white"
        />
      </div>
    </Card>
  );

  if (locked) {
    const hash = round.data?.pdfSha256 ?? pdfSha256;
    const rows = snaps.data ?? [];
    const closed = rows.filter((s) => s.status === 'Closed').length;
    const failed = rows.filter((s) => s.status === 'Retest Failed').length;
    const live = rows.filter((s) => isLive(s.status)).length;
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex justify-center">
          <Card className="flex w-full max-w-[620px] flex-col gap-[18px] p-[30px]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-state-ok/15 text-state-ok">
              <Check aria-hidden="true" className="h-5 w-5" />
            </div>
            <div>
              <h2 className="m-0 font-display text-[22px] font-semibold">{t.issuedTitle(roundLabel)}</h2>
              <div className="text-sm text-muted-foreground">{t.issuedBody}</div>
            </div>
            {snaps.data && (
              <div className="flex flex-wrap items-center gap-3">
                {closed > 0 && <Badge tone="ok">{t.counts.closed(closed)}</Badge>}
                {failed > 0 && <Badge tone="high">{t.counts.failed(failed)}</Badge>}
                <Badge>{t.counts.live(live)}</Badge>
              </div>
            )}
            <KeyValueList
              rows={[
                { label: t.file, value: baseName(round.data?.pdfPath), mono: true },
                { label: t.hash, value: hash ? <Mono title={hash}>{shortHash(hash)}</Mono> : '' },
                { label: t.issuedAt, value: formatDateTime(round.data?.issuedAt) },
              ]}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild>
                <a href={pdfUrl} target="_blank" rel="noreferrer">
                  <Download aria-hidden="true" />
                  {t.downloadPdf}
                </a>
              </Button>
            </div>
          </Card>
        </div>
        {preview}
      </div>
    );
  }

  const blocking = result?.blocking ?? [];
  const warnings = result?.warnings ?? [];

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
        <SectionCard
          title={t.checksTitle}
          description={result ? t.checksSummary(blocking.length, warnings.length) : validate.isPending ? undefined : t.checksNotRun}
          action={
            <Button variant="outline" size="sm" loading={validate.isPending} onClick={() => validate.mutate()}>
              {result ? t.runAgain : t.run}
            </Button>
          }
        >
          {!result && validate.isPending && <TableSkeleton rows={4} label={t.checksRunning} />}
          {result && (
            <ul className="m-0 list-none p-0">
              {blocking.map((it, i) => (
                <CheckRow
                  key={`b-${it.code}-${it.entityId ?? ''}-${i}`}
                  kind="blocking"
                  title={codeToText(it.code, t.unknownCheck)}
                  detail={detailOf(it, 'blocking')}
                  action={actionOf(it)}
                />
              ))}
              {warnings.map((it, i) => (
                <CheckRow
                  key={`w-${it.code}-${it.entityId ?? ''}-${i}`}
                  kind="warning"
                  title={codeToText(it.code, t.unknownCheck)}
                  detail={detailOf(it, 'warning')}
                  action={actionOf(it)}
                />
              ))}
              {blocking.length === 0 && warnings.length === 0 && (
                <CheckRow kind="passed" title={t.allClear} detail={t.allClearBody} />
              )}
            </ul>
          )}
        </SectionCard>

        <SectionCard title={t.issueTitle(roundLabel)} description={t.issueHint}>
          {issue.isPending ? (
            <JobLoader label={t.rendering} detail={t.renderingDetail} />
          ) : (
            <div className="flex min-w-0 flex-col gap-4">
              {result === null ? (
                <Alert variant="info" title={t.runFirstTitle}>
                  {t.runFirstBody}
                </Alert>
              ) : blocking.length > 0 ? (
                <Alert variant="error" title={t.clearBlocking(blocking.length)}>
                  {t.clearBlockingBody}
                </Alert>
              ) : (
                <Alert variant="success" title={t.readyTitle}>
                  {t.readyBody(warnings.length)}
                </Alert>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" asChild>
                  <a href={pdfUrl} target="_blank" rel="noreferrer">
                    <Download aria-hidden="true" />
                    {t.downloadDraft}
                  </a>
                </Button>
                <Button disabled={!canIssue} onClick={() => setConfirmOpen(true)}>
                  <Send aria-hidden="true" />
                  {t.issueButton(roundLabel)}
                </Button>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="min-w-0 flex-[2_1_480px]">{preview}</div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t.confirmTitle(roundLabel)}
        description={t.confirmBody}
        confirmLabel={t.issueButton(roundLabel)}
        cancelLabel={ui.common.actions.cancel}
        destructive={false}
        onConfirm={() => {
          setConfirmOpen(false);
          issue.mutate();
        }}
      />
    </div>
  );
}
