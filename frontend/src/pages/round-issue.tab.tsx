import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Download, ExternalLink, Maximize2, MoveHorizontal, RefreshCcw, Send, ZoomIn, ZoomOut, Play } from '../components/icons';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { isLive } from '../lib/status';
import { Card, SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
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

const PAGE_W = 794; // A4 width in CSS px at 96 dpi
const PAGE_H = 1123; // A4 height in CSS px
const ZOOM_STEPS = [25, 50, 75, 100, 125, 150, 200, 300];
type Zoom = 'fitWidth' | number;

/**
 * Report preview: the HTML is drawn at A4 width and scaled with zoom
 * controls (fit width or a fixed percentage). The iframe keeps its own
 * height and the viewport scrolls, so the whole document can be checked.
 * `fill` makes it take the height of a parent (used in the full-size dialog).
 * Same-origin sandbox lets us read the document height; scripts stay blocked.
 */
function ReportPreview({
  previewUrl,
  previewKey,
  roundLabel,
  onRefresh,
  onExpand,
  title,
  fill = false,
}: {
  previewUrl: string;
  previewKey: number;
  roundLabel: string;
  onRefresh: () => void;
  onExpand?: () => void;
  title?: string;
  fill?: boolean;
}) {
  const t = ui.finding.issue;
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewW, setViewW] = useState(0);
  const [docH, setDocH] = useState(PAGE_H);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const pageTops = useRef<number[]>([]);
  const [zoom, setZoom] = useState<Zoom>('fitWidth');

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setViewW(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitScale = viewW > 0 ? Math.min(viewW / PAGE_W, 1.5) : 1;
  const scale = zoom === 'fitWidth' ? fitScale : zoom / 100;
  const pct = Math.round(scale * 100);

  const zoomOut = () => setZoom([...ZOOM_STEPS].reverse().find((z) => z < pct) ?? ZOOM_STEPS[0]);
  const zoomIn = () => setZoom(ZOOM_STEPS.find((z) => z > pct) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]);

  // The page on screen is the last page whose top has scrolled past the
  // upper third of the viewport. Tops are measured in the document's own px.
  const updateCurrent = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    const probe = vp.scrollTop + vp.clientHeight / 3;
    let idx = 0;
    pageTops.current.forEach((top, i) => {
      if (top * scale <= probe) idx = i;
    });
    setCurrentPage(idx + 1);
  };
  const templateQ = useQuery({
    queryKey: ['report-template'],
    queryFn: () => api.get<{ template: string }>('/reportTemplates/getReportTemplate'),
  });

  useEffect(() => {
    updateCurrent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, pageCount]);

  return (
    <div className={`flex min-h-0 flex-col ${fill ? 'h-full' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {title && <h3 className="m-0 mr-auto font-display text-[17px] font-semibold tracking-[-0.01em]">{title}</h3>}
        <div className={`flex flex-wrap items-center gap-2 ${title ? '' : 'ml-auto'}`}>
          {/* The template the preview is drawn in (Settings → Report templates). */}
          {templateQ.data && (
            <Link
              to="/settings/templates"
              className="mr-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground no-underline transition-colors hover:bg-muted hover:text-foreground"
            >
              {ui.settings.templates.chip(ui.settings.templates.names[templateQ.data.template] ?? templateQ.data.template)}
            </Link>
          )}
          <Button variant="outline" size="icon-sm" aria-label={t.refresh} onClick={onRefresh}>
            <RefreshCcw aria-hidden="true" />
          </Button>
          <Button variant="outline" size="icon-sm" asChild>
            <a href={previewUrl} target="_blank" rel="noreferrer" aria-label={t.openNewTab}>
              <ExternalLink aria-hidden="true" />
            </a>
          </Button>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <Button variant="outline" size="icon-sm" aria-label={t.zoomOut} onClick={zoomOut}>
            <ZoomOut aria-hidden="true" />
          </Button>
          <span className="min-w-[3rem] text-center text-sm tabular-nums text-muted-foreground">{t.zoomLabel(pct)}</span>
          <Button variant="outline" size="icon-sm" aria-label={t.zoomIn} onClick={zoomIn}>
            <ZoomIn aria-hidden="true" />
          </Button>
          <span className="min-w-[6.5rem] text-center text-sm tabular-nums text-muted-foreground">{t.pageOf(currentPage, pageCount)}</span>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <Button
            variant={zoom === 'fitWidth' ? 'secondary' : 'outline'}
            className={zoom === 'fitWidth' ? 'border-foreground hover:bg-raised' : undefined}
            size="icon-sm"
            aria-label={t.fitWidth}
            onClick={() => setZoom('fitWidth')}
          >
            <MoveHorizontal aria-hidden="true" />
          </Button>
          {onExpand && (
            <>
              <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
              <Button variant="outline" size="icon-sm" aria-label={t.expand} onClick={onExpand}>
                <Maximize2 aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div
        ref={viewportRef}
        onScroll={updateCurrent}
        className={`mt-3 overflow-auto rounded-xl bg-muted p-4 ${fill ? 'min-h-0 flex-1' : 'h-[calc(100vh-14rem)] min-h-[420px]'}`}
      >
        <div className="relative mx-auto" style={{ width: PAGE_W * scale, height: docH * scale }}>
          <iframe
            key={previewKey}
            src={previewUrl}
            title={t.previewFrame(roundLabel)}
            scrolling="no"
            onLoad={(e) => {
              const doc = e.currentTarget.contentDocument;
              if (!doc) return;
              setDocH(Math.max(doc.documentElement.scrollHeight, PAGE_H));
              const scrollY = doc.defaultView?.scrollY ?? 0;
              const sections = Array.from(doc.querySelectorAll<HTMLElement>('section.page'));
              pageTops.current = sections.map((el) => el.getBoundingClientRect().top + scrollY);
              setPageCount(sections.length || Math.max(1, Math.ceil(doc.documentElement.scrollHeight / PAGE_H)));
            }}
            // Same-origin needed for the session cookie; sandbox restricts the
            // preview from running scripts even though the backend already
            // disables them server-side.
            sandbox="allow-same-origin"
            className="absolute left-0 top-0 rounded-sm border-0 bg-white"
            style={{ width: PAGE_W, height: docH, transform: `scale(${scale})`, transformOrigin: '0 0' }}
          />
        </div>
      </div>
    </div>
  );
}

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
  const [previewOpen, setPreviewOpen] = useState(false);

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
    queryKey: ['snapshots', roundId],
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
    } else if (item.code === 'PHASES_PENDING') {
      to = `${engagementTabHref(engagementId, 'scope', roundId)}&section=phases`;
      label = t.openPhases;
    }
    if (!to) return null;
    return (
      <Button asChild variant="outline" size="icon-sm" aria-label={label}>
        <Link to={to}>
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    );
  }

  const preview = (
    <Card className="min-w-0 p-card">
      <ReportPreview
        title={t.previewTitle}
        previewUrl={previewUrl}
        previewKey={previewKey}
        roundLabel={roundLabel}
        onRefresh={() => setPreviewKey((n) => n + 1)}
        onExpand={() => setPreviewOpen(true)}
      />
    </Card>
  );

  if (locked) {
    const hash = round.data?.pdfSha256 ?? pdfSha256;
    const rows = snaps.data ?? [];
    const closed = rows.filter((s) => s.status === 'Closed').length;
    const failed = rows.filter((s) => s.status === 'Retest Failed').length;
    const live = rows.filter((s) => isLive(s.status)).length;
    return (
      <div className="flex min-w-0 flex-col gap-[var(--section-gap)]">
        <div className="flex justify-center">
          <Card className="flex w-full max-w-[620px] flex-col gap-[18px] p-card">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-raised text-state-ok">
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
                { label: t.hash, value: hash ? <Mono>{shortHash(hash)}</Mono> : '' },
                { label: t.issuedAt, value: formatDateTime(round.data?.issuedAt) },
              ]}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button size="icon" aria-label={t.downloadPdf} asChild>
                <a href={pdfUrl} target="_blank" rel="noreferrer">
                  <Download aria-hidden="true" />
                  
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
    <div className="flex flex-wrap items-start gap-[var(--section-gap)]">
      <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-[var(--section-gap)]">
        <SectionCard
          title={t.checksTitle}
          description={result ? t.checksSummary(blocking.length, warnings.length) : validate.isPending ? undefined : t.checksNotRun}
          action={
            <Button aria-label={result ? t.runAgain : t.run} variant="outline" size="icon-sm" loading={validate.isPending} onClick={() => validate.mutate()}>
              <Play aria-hidden="true" />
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

        <SectionCard
          title={t.issueTitle(roundLabel)}
          description={t.issueHint}
          action={
            !issue.isPending && (
              <div className="flex items-center gap-2">
                <Button size="icon" aria-label={t.downloadDraft} variant="outline" asChild>
                  <a href={pdfUrl} target="_blank" rel="noreferrer">
                    <Download aria-hidden="true" />
                    
                  </a>
                </Button>
                <Button size="icon" aria-label={t.issueButton(roundLabel)} disabled={!canIssue} onClick={() => setConfirmOpen(true)}>
                  <Send aria-hidden="true" />
                </Button>
              </div>
            )
          }
        >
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
            </div>
          )}
        </SectionCard>
      </div>

      <div className="min-w-0 flex-[2_1_480px] lg:sticky lg:top-20 lg:self-start">{preview}</div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="flex h-[92vh] max-h-[92vh] max-w-[min(1200px,96vw)] flex-col overflow-hidden p-5">
          <DialogHeader>
            <DialogTitle>{t.previewFrame(roundLabel)}</DialogTitle>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col">
            <ReportPreview
              fill
              previewUrl={previewUrl}
              previewKey={previewKey}
              roundLabel={roundLabel}
              onRefresh={() => setPreviewKey((n) => n + 1)}
            />
          </div>
        </DialogContent>
      </Dialog>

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
