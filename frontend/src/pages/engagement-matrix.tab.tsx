import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ui } from '@vapt/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { isLive, SEVERITY_ORDER } from '../lib/status';
import type { FindingListItem } from '../lib/types';
import { Card } from '../components/ui/card';
import { Checkbox } from '../components/ui/checkbox';
import { Select } from '../components/ui/select';
import { TableSkeleton } from '../components/ui/misc';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';
import { EmptyState, ErrorState, Mono, Muted, PageHeader, Stack } from '../components/page';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/table';

export type MatrixCell = {
  roundLabel: string;
  roundId: string;
  status: string | null;
};

export type MatrixRow = {
  code: string;
  title: string;
  severity: string;
  firstSeenRoundLabel: string;
  cells: MatrixCell[];
};

export type MatrixVM = {
  engagementId: string;
  rounds: { id: string; label: string; seq: number; status: string }[];
  rows: MatrixRow[];
};

const lastStatus = (row: MatrixRow) => [...row.cells].reverse().find((c) => c.status)?.status ?? null;

/** Status of the nearest earlier round that holds the finding. */
const previousStatus = (row: MatrixRow, index: number) =>
  [...row.cells.slice(0, index)].reverse().find((c) => c.status)?.status ?? null;

/**
 * Status matrix (L10): every finding down the side, every round across, the
 * snapshot status in each cell. A cell with no snapshot is left empty: the
 * finding was not part of that round. A live status after an earlier Closed
 * is shown as reopened.
 */
export function MatrixTab({ engagementId }: { engagementId: string }) {
  const t = ui.engagement.matrix;
  const [severity, setSeverity] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [hideClosed, setHideClosed] = useState(false);

  const q = useQuery({
    queryKey: ['matrix', engagementId],
    queryFn: () => api.get<MatrixVM>(`/engagements/${engagementId}/getFindingsMatrix`),
  });
  // The matrix rows carry codes only; the finding ids for the links come from here.
  const findingsQ = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/listFindings`),
  });
  const idByCode = useMemo(() => new Map((findingsQ.data ?? []).map((f) => [f.code, f.id])), [findingsQ.data]);

  const header = <PageHeader size="sm" title={t.title} subtitle={t.subtitle} />;

  if (q.isLoading) {
    return (
      <Stack>
        {header}
        <Card className="p-2.5">
          <TableSkeleton rows={6} label={t.loading} />
        </Card>
      </Stack>
    );
  }
  if (q.isError || !q.data) {
    return (
      <Stack>
        {header}
        <ErrorState
          message={q.error instanceof ApiError ? codeToText(q.error.code, ui.common.state.loadFailedBody) : undefined}
          onRetry={() => q.refetch()}
        />
      </Stack>
    );
  }

  const { rounds, rows } = q.data;

  if (rounds.length === 0) {
    return (
      <Stack>
        {header}
        <EmptyState title={t.noRoundsTitle} body={t.noRoundsBody} />
      </Stack>
    );
  }
  if (rows.length === 0) {
    return (
      <Stack>
        {header}
        <EmptyState title={t.emptyTitle} body={t.emptyBody} />
      </Stack>
    );
  }

  const shown = rows.filter((row) => {
    if (severity && row.severity !== severity) return false;
    if (changedOnly && new Set(row.cells.map((c) => c.status).filter(Boolean)).size < 2) return false;
    if (hideClosed && lastStatus(row) === 'Closed') return false;
    return true;
  });

  return (
    <Stack>
      {header}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="w-full sm:w-[170px]">
          <Select aria-label={t.severityFilter} value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="">{t.allSeverities}</option>
            {SEVERITY_ORDER.map((s) => (
              <option key={s} value={s}>
                {ui.common.severityFull[s]}
              </option>
            ))}
          </Select>
        </div>
        <Checkbox label={t.changedOnly} checked={changedOnly} onChange={(e) => setChangedOnly(e.target.checked)} />
        <Checkbox label={t.hideClosed} checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} />
        <Muted className="ml-auto">{t.count(shown.length, rounds.length)}</Muted>
      </div>

      {shown.length === 0 ? (
        <EmptyState title={t.noMatchTitle} body={t.noMatchBody} />
      ) : (
        <Card className="p-2.5">
          <Table style={{ minWidth: 520 + rounds.length * 150 }}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t.colId}</TableHead>
                <TableHead scope="col">{t.colFinding}</TableHead>
                <TableHead scope="col">{t.colSeverity}</TableHead>
                <TableHead scope="col">{t.colFirstSeen}</TableHead>
                {rounds.map((r) => (
                  <TableHead key={r.id} scope="col">
                    {r.status === 'draft' ? t.draftColumn(r.label) : r.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((row) => {
                const id = idByCode.get(row.code);
                const linkRound = [...row.cells].reverse().find((c) => c.status)?.roundId;
                return (
                  <TableRow key={row.code}>
                    <TableHead scope="row" className="whitespace-nowrap">
                      {id && linkRound ? (
                        <Link
                          to={`/engagements/${engagementId}/rounds/${linkRound}/findings/${id}`}
                          className="font-mono text-[13px] font-medium"
                        >
                          {row.code}
                        </Link>
                      ) : (
                        <Mono>{row.code}</Mono>
                      )}
                    </TableHead>
                    <TableCell>{row.title}</TableCell>
                    <TableCell>
                      <SeverityBadge severity={row.severity} />
                    </TableCell>
                    <TableCell>{row.firstSeenRoundLabel && <Mono>{row.firstSeenRoundLabel}</Mono>}</TableCell>
                    {row.cells.map((c, i) => (
                      <TableCell key={c.roundId}>
                        {c.status && (
                          <StatusBadge
                            status={c.status}
                            reopened={isLive(c.status) && previousStatus(row, i) === 'Closed'}
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </Stack>
  );
}
