import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Filter, History, X } from '../../components/icons';
import { ui } from '@security-report/content';
import { cn } from '../../lib/utils';
import { api } from '../../lib/api';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { TableSkeleton } from '../../components/ui/misc';
import { DataTable } from '../../components/ui/data-table';
import type { ColumnDef } from '@tanstack/react-table';
import { DEFAULT_PAGE_SIZE, TablePager } from '../../components/ui/table-pager';
import { EmptyState, ErrorState, Mono, Muted } from '../../components/page';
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
      // Takes the width the other columns leave; a long path wraps.
      meta: { className: 'sm:w-full sm:min-w-[220px]' },
      cell: ({ row }) => (
        <Mono className="break-all">
          {row.original.path}
        </Mono>
      ),
    },
    {
      accessorKey: 'actorUsername',
      header: t.columns.actor,
      cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{row.original.actorUsername ?? '—'}</span>,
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
    <SectionCard
      title={t.title}
      description={t.description}
      action={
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
    >
      <div className="flex flex-col gap-3">


      {exportError && <Muted className="text-sev-critical">{t.exportFailed}</Muted>}

      {q.isLoading ? (
        <TableSkeleton rows={8} label={t.loading} />
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<History aria-hidden="true" />} title={t.empty} />
      ) : (
        <DataTable columns={auditColumns(t)} data={rows} empty={t.empty} />
      )}

      {!q.isLoading && !q.isError && (
        <TablePager
          page={page}
          pageSize={pageSize}
          total={total}
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      )}
      </div>
    </SectionCard>
  );
}
