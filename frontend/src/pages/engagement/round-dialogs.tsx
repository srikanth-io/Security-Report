import { useKeptDraft } from '../../lib/kept-draft';
import { Check } from '../../components/icons';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { SEVERITY_ORDER } from '../../lib/status';
import type { Round } from '../../lib/types';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { DateInput } from '../../components/ui/date-input';
import { TableSkeleton } from '../../components/ui/misc';
import { Textarea } from '../../components/ui/textarea';
import { SeverityBadge } from '../../components/severity-badge';
import { StatusBadge } from '../../components/status-badge';
import { EmptyState, ErrorState, Field, Mono } from '../../components/page';
import { useToast } from '../../providers/toast.provider';
import { correctionSource, nextCorrectionLabel, nextRetestLabel, todayIso } from './format';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { PagedRows } from '../../components/ui/table-pager';

export type RoundSnapshot = {
  findingId: string;
  status: string;
  severity: string;
  cvssScore: number;
  cvssVector: string;
  finding: { id: string; code: string; title: string; shortTitle: string | null; owaspTop10: string | null };
};

/** Statuses a retest does not carry forward (rounds.service TERMINAL). */
const TERMINAL = ['Closed', 'False Positive', 'Risk Accepted'];

const errorText = (e: unknown, fallback: string) =>
  codeToText(e instanceof ApiError ? e.code : 'HTTP_0', fallback);

/**
 * Start correction (L07a). The API copies the latest round that is not itself
 * a correction, with its findings, narrative and roadmap, into a new draft.
 */
export function StartCorrectionDialog({
  open,
  engagementId,
  rounds,
  onClose,
  onCreated,
}: {
  open: boolean;
  engagementId: string;
  rounds: Round[];
  onClose: () => void;
  onCreated: (roundId: string) => void;
}) {
  const t = ui.engagement.correction;
  const qc = useQueryClient();
  const toast = useToast();
  const [reportDate, setReportDate] = useState<string>(todayIso());
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReportDate(todayIso());
      setNotes('');
      setErr(null);
    }
  }, [open]);

  useKeptDraft({
    key: `new-correction:${engagementId}`,
    open,
    value: { reportDate, notes },
    restore: (v) => {
      setReportDate(v.reportDate);
      setNotes(v.notes);
    },
  });

  const source = correctionSource(rounds);
  const draft = rounds.find((r) => r.status === 'draft');
  const sourceLabel = source?.label ?? '';
  const nextLabel = source ? nextCorrectionLabel(rounds, source) : '';

  const create = useMutation({
    mutationFn: () =>
      api.post<{ id: string; label: string }>(`/engagements/${engagementId}/createRound`, {
        kind: 'correction',
        reportDate: reportDate || undefined,
        notes: notes || undefined,
      }),
    onSuccess: (round) => {
      qc.invalidateQueries({ queryKey: ['rounds', engagementId] });
      qc.invalidateQueries({ queryKey: ['matrix', engagementId] });
      toast.success(t.created(round.label), t.createdBody(sourceLabel));
      onCreated(round.id);
      onClose();
    },
    onError: (e) => setErr(errorText(e, t.failed)),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.title(sourceLabel)}</DialogTitle>
          <DialogDescription>{t.body(sourceLabel, nextLabel)}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          <Field label={t.reason} htmlFor="sc-notes">
            <Textarea
              id="sc-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
            />
          </Field>
          <Field label={t.reportDate} htmlFor="sc-date" hint={t.reportDateHint}>
            <DateInput id="sc-date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} />
          </Field>
          {draft && (
            <Alert variant="info" title={t.draftTitle(draft.label)}>
              {t.draftBody(draft.label)}
            </Alert>
          )}
          {err && (
            <Alert variant="error" title={err} />
          )}
          <DialogFooter>
            <Button size="icon" aria-label={t.submit(nextLabel)} type="submit" loading={create.isPending} disabled={!source || !!draft}>
              <Check aria-hidden="true" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Start retest (L14), as a wide dialog: the live findings that will be
 * carried forward on the left, the new round's details on the right. The API
 * carries every live finding forward as Retest Required.
 */
export function StartRetestDialog({
  open,
  engagementId,
  rounds,
  onClose,
  onCreated,
}: {
  open: boolean;
  engagementId: string;
  rounds: Round[];
  onClose: () => void;
  onCreated: (roundId: string) => void;
}) {
  const t = ui.engagement.retest;
  const qc = useQueryClient();
  const toast = useToast();
  const [testedAppVersion, setTestedAppVersion] = useState('');
  const [reportDate, setReportDate] = useState<string>(todayIso());
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTestedAppVersion('');
      setReportDate(todayIso());
      setNotes('');
      setErr(null);
    }
  }, [open]);

  useKeptDraft({
    key: `new-retest:${engagementId}`,
    open,
    value: { testedAppVersion, reportDate, notes },
    restore: (v) => {
      setTestedAppVersion(v.testedAppVersion);
      setReportDate(v.reportDate);
      setNotes(v.notes);
    },
  });

  const latest = useMemo(() => [...rounds].sort((a, b) => b.seq - a.seq)[0] ?? null, [rounds]);
  const draft = useMemo(() => rounds.find((r) => r.status === 'draft') ?? null, [rounds]);
  const nextLabel = nextRetestLabel(rounds);

  const snapshotsQ = useQuery({
    queryKey: ['snapshots', latest?.id],
    queryFn: () => api.get<RoundSnapshot[]>(`/rounds/${latest?.id}/listSnapshots`),
    enabled: open && !!latest,
  });

  const live = useMemo(
    () =>
      (snapshotsQ.data ?? [])
        .filter((s) => !TERMINAL.includes(s.status))
        .sort(
          (a, b) =>
            SEVERITY_ORDER.indexOf(a.severity as (typeof SEVERITY_ORDER)[number]) -
              SEVERITY_ORDER.indexOf(b.severity as (typeof SEVERITY_ORDER)[number]) ||
            b.cvssScore - a.cvssScore,
        ),
    [snapshotsQ.data],
  );

  const create = useMutation({
    mutationFn: () =>
      api.post<{ id: string; label: string }>(`/engagements/${engagementId}/createRound`, {
        kind: 'retest',
        testedAppVersion: testedAppVersion || undefined,
        reportDate: reportDate || undefined,
        notes: notes || undefined,
      }),
    onSuccess: (round) => {
      qc.invalidateQueries({ queryKey: ['rounds', engagementId] });
      qc.invalidateQueries({ queryKey: ['matrix', engagementId] });
      toast.success(t.created(round.label), t.createdBody(round.label));
      onCreated(round.id);
      onClose();
    },
    onError: (e) => setErr(errorText(e, t.failed)),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[1040px]">
        <DialogHeader>
          <DialogTitle>{t.title(nextLabel)}</DialogTitle>
          <DialogDescription>{t.body}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          {/* Two cards side by side, one height: the carried findings
              (title, count, table, pager) and the new round details. */}
          <div className="flex flex-wrap items-stretch gap-4">
            <SectionCard
              className="min-w-0 flex-[2_1_480px] tile shadow-none"
              title={t.listTitle(latest?.label ?? '')}
              description={snapshotsQ.data ? t.listCount(live.length) : undefined}
            >
              {snapshotsQ.isLoading && <TableSkeleton rows={5} label={t.listLoading} />}
              {snapshotsQ.isError && <ErrorState onRetry={() => snapshotsQ.refetch()} />}
              {snapshotsQ.data && live.length === 0 && <EmptyState title={t.listEmpty} />}
              {live.length > 0 && (
                <div>
                  <PagedRows rows={live}>
                    {(pageRows) => (
                      <Table style={{ minWidth: 480 }}>
                        <TableHeader>
                          <TableRow>
                            <TableHead scope="col">{t.colId}</TableHead>
                            <TableHead scope="col">{t.colFinding}</TableHead>
                            <TableHead scope="col">{t.colSeverity}</TableHead>
                            <TableHead scope="col">{t.colStatus(latest?.label ?? '')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pageRows.map((s) => (
                            <TableRow key={s.findingId}>
                              <TableHead scope="row">
                                <Mono>{s.finding.code}</Mono>
                              </TableHead>
                              <TableCell>{s.finding.shortTitle ?? s.finding.title}</TableCell>
                              <TableCell>
                                <SeverityBadge severity={s.severity} />
                              </TableCell>
                              <TableCell>
                                <StatusBadge status={s.status} />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </PagedRows>
                </div>
              )}
            </SectionCard>

            <SectionCard className="min-w-0 flex-[1_1_280px] tile shadow-none" title={t.detailsTitle}>
              <div className="flex flex-col gap-4">
              <Field label={t.label} htmlFor="sr-label" hint={t.labelHint}>
                <Input id="sr-label" mono value={nextLabel} disabled readOnly />
              </Field>
              <Field label={t.build} htmlFor="sr-build" hint={t.buildHint}>
                <Input
                  id="sr-build"
                  value={testedAppVersion}
                  onChange={(e) => setTestedAppVersion(e.target.value)}
                  placeholder={t.buildPlaceholder}
                  maxLength={64}
                />
              </Field>
              <Field label={t.date} htmlFor="sr-date">
                <DateInput id="sr-date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} />
              </Field>
              <Field label={t.note} htmlFor="sr-notes">
                <Textarea
                  id="sr-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={2000}
                />
              </Field>
              {snapshotsQ.data && (
                <Alert variant="info" title={t.moveTitle(live.length)}>
                  {t.moveBody}
                </Alert>
              )}
              </div>
            </SectionCard>
          </div>
          {err && <Alert variant="error" title={err} />}
          <DialogFooter>
            <Button size="icon" aria-label={t.submit(nextLabel)}
              type="submit"
              loading={create.isPending}
              disabled={!latest || !!draft}
            >
              <Check aria-hidden="true" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
