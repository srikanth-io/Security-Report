import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Filter, History, X } from '../../components/icons';
import { ui } from '@vapt/content';
import { cn } from '../../lib/utils';
import { api } from '../../lib/api';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { TableSkeleton } from '../../components/ui/misc';
import { DataTable } from '../../components/ui/data-table';
import type { ColumnDef } from '@tanstack/react-table';
import { Pagination } from '../../components/ui/pagination';
import { EmptyState, ErrorState, Mono, Muted, PageHeader } from '../../components/page';
import { errorText, formatDateTime } from './util';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';

// Audit log: every API call, newest first, cursor-paged. Filter is hidden
// until the Filter button is pressed. Export uses the same search and period
// and always includes every record type.
const t = ui.settings.audit;

function auditColumns(t: typeof ui.settings.audit): ColumnDef<AuditEntry, unknown>[] {
  return [
    {
      accessorKey: 'at',
      header: t.columns.time,
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => <Muted>{formatDateTime(row.original.at)}</Muted>,
    },
    {
      accessorKey: 'method',
      header: t.columns.method,
      cell: ({ row }) => <Mono className="font-semibold">{row.original.method}</Mono>,
    },
    {
      accessorKey: 'path',
      header: t.columns.request,
      meta: { className: 'max-w-[420px]' },
      cell: ({ row }) => (
        <Mono className="block truncate" title={row.original.path}>
          {row.original.path}
        </Mono>
      ),
    },
    {
      accessorKey: 'actorUsername',
      header: t.columns.actor,
      cell: ({ row }) => <span className="truncate text-muted-foreground">{row.original.actorUsername ?? '—'}</span>,
    },
    {
      accessorKey: 'statusCode',
      header: t.columns.status,
      cell: ({ row }) => <Mono className={cn(statusClass(row.original.statusCode))}>{row.original.statusCode}</Mono>,
    },
  ];
}

type AuditEntry = {
  id: string;
  at: string;
  action: string;
  method: string;
  path: string;
  statusCode: number;
  actorUsername: string | null;
  entity: string | null;
  entityId: string | null;
  diff: unknown;
};

const PAGE_SIZES = [10, 20, 50, 100];
const DEFAULT_PAGE_SIZE = 10;

type AuditPage = { items: AuditEntry[]; total: number; page: number; pageSize: number; pageCount: number };

type Filters = { q: string; period: string };
const EMPTY: Filters = { q: '', period: '' };
const PERIODS = ['', '1m', '3m', '1y'] as const;
const PERIOD_LABEL: Record<string, string> = { '': t.periods.all, '1m': t.periods.m1, '3m': t.periods.m3, '1y': t.periods.y1 };

function statusClass(status: number): string {
  if (status >= 500) return 'text-sev-critical';
  if (status >= 400) return 'text-sev-medium';
  return '';
}

function queryString(f: Filters, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...extra })) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
}

const isFiltered = (f: Filters) => Boolean(f.q || f.period);

export function AuditSection() {
  const [open, setOpen] = useState(false);
  // The search box is debounced so typing does not fire a request per key.
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((cur) => (cur.q === draft.q && cur.period === draft.period ? cur : draft));
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [draft]);

  const q = useQuery({
    queryKey: ['audit', filters, page, pageSize],
    queryFn: () =>
      api.get<AuditPage>(`/audit/listAuditLog${queryString(filters, { page: String(page), pageSize: String(pageSize) })}`),
    placeholderData: (prev) => prev,
  });

  const rows = q.data?.items ?? [];
  const total = q.data?.total ?? 0;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  async function exportLog() {
    setExporting(true);
    setExportError(false);
    try {
      const blob = await api.get<Blob>(`/audit/exportAuditLog${queryString(filters)}`, { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.href = url;
      a.download = `audit-log-${isFiltered(filters) ? 'filtered' : 'all'}-${stamp}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        size="sm"
        title={t.title}
        subtitle={t.description}
        actions={
          <div className="flex flex-wrap gap-2">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button aria-label={t.filter} variant="outline" size="icon-sm">
                  <Filter aria-hidden="true" className="h-4 w-4" />
                  
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(92vw,560px)] p-4">
                <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-center">
            <Input aria-label={t.search} placeholder={t.search} value={draft.q} onChange={(e) => setDraft((d) => ({ ...d, q: e.target.value }))} />
            <Select aria-label={t.period} value={draft.period} onChange={(e) => setDraft((d) => ({ ...d, period: e.target.value }))}>
              {PERIODS.map((p) => (
                <option key={p || 'all'} value={p}>
                  {PERIOD_LABEL[p]}
                </option>
              ))}
            </Select>
            <Button aria-label={t.clear} variant="ghost" size="icon-sm" disabled={!isFiltered(draft)} onClick={() => setDraft(EMPTY)}>
              <X aria-hidden="true" className="h-4 w-4" />
              
            </Button>
                  </div>
              </PopoverContent>
            </Popover>
            <Button aria-label={exporting ? t.exporting : t.export} variant="outline" size="icon-sm" disabled={exporting} onClick={() => void exportLog()}>
              <Download aria-hidden="true" className="h-4 w-4" />
              
            </Button>
          </div>
        }
      />


      {exportError && <Muted className="text-sev-critical">{t.exportFailed}</Muted>}

      {q.isLoading ? (
        <Card className="p-card">
          <TableSkeleton rows={8} label={t.loading} />
        </Card>
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<History aria-hidden="true" />} title={t.empty} />
      ) : (
        <Card className="overflow-hidden p-0">
          <DataTable columns={auditColumns(t)} data={rows} empty={t.empty} />
        </Card>
      )}

      {!q.isLoading && !q.isError && total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Muted>{t.rowsPerPage}</Muted>
            <div className="w-[96px]">
              <Select
                aria-label={t.rowsPerPage}
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </div>
            <Muted>{t.showingRange(from, to, total)}</Muted>
          </div>
          <Pagination
            page={page}
            pageCount={q.data?.pageCount ?? 1}
            onPageChange={setPage}
            labels={{ previous: t.previous, next: t.next, page: t.pageLabel }}
          />
        </div>
      )}
    </div>
  );
}
