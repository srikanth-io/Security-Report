import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, Download, Plus, ScanSearch, Upload, X } from '../../components/icons';
import { ui } from '@vapt/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { SEVERITY_ORDER, statusLabel } from '../../lib/status';
import type { FindingListItem, Round } from '../../lib/types';
import { FINDING_STATUSES } from '../../lib/types';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Checkbox } from '../../components/ui/checkbox';
import { SearchInput } from '../../components/ui/search-input';
import { Select } from '../../components/ui/select';
import { TableSkeleton } from '../../components/ui/misc';
import { Tooltip } from '../../components/ui/tooltip';
import { SeverityBadge } from '../../components/severity-badge';
import { StatusBadge } from '../../components/status-badge';
import { EmptyState, ErrorState, LockedBanner, Mono, Muted, Pager, Stack } from '../../components/page';
import { AddFindingDialog, FromLibraryDialog } from './finding-dialogs';
import { ScanImportDialog } from './scan-import-dialog';
import { useToast } from '../../providers/toast.provider';
import { FindingsImportDialog } from './findings-transfer-dialog';
import { downloadText } from '../../lib/transfer';
import { formatDate, owaspShort } from './format';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';

type SnapshotLite = { findingId: string; status: string; severity: string; cvssScore: number; cvssVector: string };
type Row = FindingListItem & { firstSeenRoundId?: string | null; snapshot: SnapshotLite | null };

const PAGE_SIZE = 10;

const severityRank = (s: string | undefined) => {
  const i = SEVERITY_ORDER.indexOf(s as (typeof SEVERITY_ORDER)[number]);
  return i === -1 ? SEVERITY_ORDER.length : i;
};

/**
 * Findings list for one round (L12; L12b when the round is issued). Order is
 * severity, then score descending; findings with no snapshot in this round
 * come last.
 */
export function FindingsTab({
  engagementId,
  round,
  nextCode,
  onStartCorrection,
}: {
  engagementId: string;
  round: Round;
  /** Code the API assigns to the next finding, e.g. F-034. */
  nextCode: string;
  onStartCorrection: () => void;
}) {
  const t = ui.engagement.findings;
  const roundId = round.id;
  const locked = round.status === 'issued';
  const isRetest = round.kind === 'retest';

  const [addOpen, setAddOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [bundleOpen, setBundleOpen] = useState(false);
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const ft = ui.engagement.findingsTransfer;
  const exportFindings = async () => {
    setExporting(true);
    try {
      const b = await api.get<{ findings: unknown[] }>(`/engagements/${engagementId}/exportFindings`);
      downloadText(`findings-${round.label}-${engagementId.slice(-6)}.json`, JSON.stringify(b, null, 2), 'application/json');
      toast.success(ft.exported(b.findings.length));
    } catch (e) {
      toast.error(ft.exportFailed, codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError));
    } finally {
      setExporting(false);
    }
  };
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');
  const [retestedOnly, setRetestedOnly] = useState(false);
  const [page, setPage] = useState(0);

  const list = useQuery({
    queryKey: ['findings', engagementId, roundId],
    queryFn: async (): Promise<Row[]> => {
      const [findings, snapshots] = await Promise.all([
        api.get<Array<FindingListItem & { firstSeenRoundId?: string | null }>>(
          `/engagements/${engagementId}/listFindings`,
        ),
        api.get<SnapshotLite[]>(`/rounds/${roundId}/listSnapshots`),
      ]);
      const byFinding = new Map(snapshots.map((s) => [s.findingId, s]));
      return findings
        .map((f) => ({ ...f, snapshot: byFinding.get(f.id) ?? null }))
        .sort(
          (a, b) =>
            Number(!a.snapshot) - Number(!b.snapshot) ||
            severityRank(a.snapshot?.severity) - severityRank(b.snapshot?.severity) ||
            (b.snapshot?.cvssScore ?? 0) - (a.snapshot?.cvssScore ?? 0) ||
            a.code.localeCompare(b.code),
        );
    },
  });

  // In a retest round: new here, carried forward with a result, or still waiting.
  const roundState = (f: Row): 'new' | 'retested' | 'notRetested' | null => {
    if (!f.snapshot) return null;
    if (f.firstSeenRoundId === roundId) return 'new';
    return f.snapshot.status === 'Retest Required' ? 'notRetested' : 'retested';
  };

  const needle = search.trim().toLowerCase();
  const filtered = (list.data ?? []).filter((f) => {
    if (needle && !f.code.toLowerCase().includes(needle) && !f.title.toLowerCase().includes(needle)) return false;
    if (severity && f.snapshot?.severity !== severity) return false;
    if (status && f.snapshot?.status !== status) return false;
    if (retestedOnly && roundState(f) !== 'retested') return false;
    return true;
  });

  useEffect(() => setPage(0), [needle, severity, status, retestedOnly, roundId]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const filtering = !!needle || !!severity || !!status || retestedOnly;
  const total = list.data?.length ?? 0;

  function clearFilters() {
    setSearch('');
    setSeverity('');
    setStatus('');
    setRetestedOnly(false);
  }

  return (
    <Stack>
      {locked && (
        <LockedBanner
          actions={
            <>
              <Button aria-label={t.downloadPdf} asChild variant="outline" size="icon-sm">
                <a href={`/api/rounds/${roundId}/getReportPdf`} download>
                  <Download aria-hidden="true" />
                  
                </a>
              </Button>
              <Button aria-label={t.startCorrection} variant="outline" size="icon-sm" onClick={onStartCorrection}>
                <Plus aria-hidden="true" />
              </Button>
            </>
          }
        >
          {round.issuedAt ? t.lockedOn(round.label, formatDate(round.issuedAt)) : t.locked(round.label)}
        </LockedBanner>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button size="icon" aria-label={ft.export} variant="outline" onClick={exportFindings} disabled={exporting || total === 0}>
            <Download aria-hidden="true" />
          </Button>
          {!locked && (
            <Button size="icon" aria-label={ft.import} variant="outline" onClick={() => setBundleOpen(true)}>
              <Upload aria-hidden="true" />
            </Button>
          )}
          {!locked && (
            <Button size="icon" aria-label={ui.engagement.scanImport.action} variant="outline" onClick={() => setScanOpen(true)}>
              <ScanSearch aria-hidden="true" />
            </Button>
          )}
          {!locked && (
            <Button size="icon" aria-label={t.fromLibrary} variant="outline" onClick={() => setLibraryOpen(true)}>
              <BookOpen aria-hidden="true" />
            </Button>
          )}
          <Button size="icon" aria-label={t.addFinding} onClick={() => setAddOpen(true)} disabled={locked}>
            <Plus aria-hidden="true" />
          </Button>
        </div>
      </div>

      {list.isLoading && (
        <Card className="p-card">
          <TableSkeleton rows={6} label={t.loading} />
        </Card>
      )}
      {list.isError && (
        <ErrorState
          message={
            list.error instanceof ApiError ? codeToText(list.error.code, ui.common.state.loadFailedBody) : undefined
          }
          onRetry={() => list.refetch()}
        />
      )}
      {list.data && total === 0 && (
        <EmptyState
          title={t.emptyTitle}
          body={locked ? t.emptyLockedBody : t.emptyBody}
          actions={
            !locked && (
              <>
                <Button size="icon" aria-label={t.addFinding} onClick={() => setAddOpen(true)}>
                  <Plus aria-hidden="true" />
                </Button>
                <Button size="icon" aria-label={t.fromLibrary} variant="outline" onClick={() => setLibraryOpen(true)}>
                  <BookOpen aria-hidden="true" />
                </Button>
                <Button size="icon" aria-label={ui.engagement.scanImport.action} variant="outline" onClick={() => setScanOpen(true)}>
                  <Upload aria-hidden="true" />
                </Button>
              </>
            )
          }
        />
      )}
      {/* Search and filters live inside the list card, above the rows. */}
      {total > 0 && (
        <>
          <Card className="flex flex-col gap-2.5 p-card">
            <div className="flex flex-wrap items-center gap-3 px-1 pt-1">
              <div className="w-full sm:w-[260px]">
                <SearchInput
                  aria-label={t.search}
                  placeholder={t.searchPlaceholder}
                  value={search}
                  onSearch={setSearch}
                />
              </div>
              <div className="w-full sm:w-[160px]">
                <Select aria-label={t.severityFilter} value={severity} onChange={(e) => setSeverity(e.target.value)}>
                  <option value="">{t.allSeverities}</option>
                  {SEVERITY_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {ui.common.severityFull[s]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-full sm:w-[170px]">
                <Select aria-label={t.statusFilter} value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">{t.allStatuses}</option>
                  {FINDING_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {statusLabel(s)}
                    </option>
                  ))}
                </Select>
              </div>
              {isRetest && (
                <Checkbox
                  label={t.retestedOnly}
                  checked={retestedOnly}
                  onChange={(e) => setRetestedOnly(e.target.checked)}
                />
              )}
            </div>
            {filtered.length === 0 ? (
              <EmptyState
                title={t.noMatchTitle}
                body={t.noMatchBody}
                actions={
                  filtering && (
                    <Button aria-label={t.clearFilters} variant="outline" size="icon-sm" onClick={clearFilters}>
                      <X aria-hidden="true" />
                    </Button>
                  )
                }
              />
            ) : (
              <Table style={{ minWidth: 860 }}>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{t.colId}</TableHead>
                    <TableHead scope="col">{t.colSeverity}</TableHead>
                    <TableHead scope="col">{t.colCvss}</TableHead>
                    <TableHead scope="col">{t.colTitle}</TableHead>
                    <TableHead scope="col">{t.colOwasp}</TableHead>
                    <TableHead scope="col">{t.colStatus}</TableHead>
                    {isRetest && <TableHead scope="col">{t.colRound}</TableHead>}
                    <TableHead scope="col" className="row-actions-head w-12">
                      <span className="sr-only">{t.colActions}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((f) => {
                    const href = `/engagements/${engagementId}/rounds/${roundId}/findings/${f.id}`;
                    const state = roundState(f);
                    return (
                      <TableRow key={f.id}>
                        <TableHead scope="row" className="whitespace-nowrap">
                          <Link to={href} className="font-mono text-[13px] font-medium">
                            {f.code}
                          </Link>
                        </TableHead>
                        <TableCell>{f.snapshot && <SeverityBadge severity={f.snapshot.severity} />}</TableCell>
                        <TableCell>{f.snapshot && <Mono>{f.snapshot.cvssScore.toFixed(1)}</Mono>}</TableCell>
                        <TableCell>{f.shortTitle ?? f.title}</TableCell>
                        <TableCell>{f.owaspTop10 && <Tooltip label={f.owaspTop10}><Mono>{owaspShort(f.owaspTop10)}</Mono></Tooltip>}</TableCell>
                        <TableCell>
                          {f.snapshot ? <StatusBadge status={f.snapshot.status} /> : <Muted>{t.notInRound}</Muted>}
                        </TableCell>
                        {isRetest && (
                          <TableCell>
                            {state === 'retested' && <span className="text-[13px]">{t.retested}</span>}
                            {state === 'new' && <span className="text-[13px]">{t.isNew}</span>}
                            {state === 'notRetested' && <Muted>{t.notRetested}</Muted>}
                          </TableCell>
                        )}
                        <TableCell className="row-actions text-right">
                            <Button asChild variant="ghost" size="icon-sm">
                              <Link to={href} aria-label={t.open(f.code)}>
                                <ChevronRight aria-hidden="true" />
                              </Link>
                            </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
          {filtered.length > 0 && (
            <Pager
              shown={pageRows.length}
              total={filtered.length}
              page={page}
              pageCount={pageCount}
              onPage={setPage}
            />
          )}
        </>
      )}

      <AddFindingDialog open={addOpen} engagementId={engagementId} roundId={roundId} onClose={() => setAddOpen(false)} />
      {!locked && (
        <FindingsImportDialog open={bundleOpen} onOpenChange={setBundleOpen} engagementId={engagementId} roundId={roundId} />
      )}
      {!locked && (
        <ScanImportDialog open={scanOpen} onOpenChange={setScanOpen} engagementId={engagementId} roundId={roundId} />
      )}
      <FromLibraryDialog
        open={libraryOpen}
        engagementId={engagementId}
        roundId={roundId}
        nextCode={nextCode}
        onClose={() => setLibraryOpen(false)}
      />
    </Stack>
  );
}
