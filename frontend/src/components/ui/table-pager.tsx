import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ui } from '@security-report/content';
import { cn } from '../../lib/utils';
import { Pagination } from './pagination';
import { Select } from './select';

/** Page sizes offered under every table; 10 is the default (same as Settings → Audit log). */
export const PAGE_SIZES = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;

/**
 * Client-side paging for a table. `resetKey` (filters, search, round…) sends
 * the table back to page 1 when it changes; the page is also clamped when the
 * list shrinks, so a delete on the last page never leaves an empty page.
 */
export function usePaged<T>(rows: readonly T[], resetKey?: unknown) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const key = JSON.stringify(resetKey ?? null);
  useEffect(() => setPage(1), [key]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = useMemo(() => rows.slice((safePage - 1) * pageSize, safePage * pageSize), [rows, safePage, pageSize]);
  return {
    pageRows,
    pager: {
      page: safePage,
      pageSize,
      total: rows.length,
      onPage: setPage,
      onPageSize: (n: number) => {
        setPageSize(n);
        setPage(1);
      },
    },
  };
}

export type TablePagerProps = {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  className?: string;
};

/**
 * Footer under every table with rows (user request 2026-12-28): the
 * rows-per-page select, "1–10 of 42" and the numbered pager. The select is left
 * out while every row fits on the smallest page, where it would do nothing.
 */
export function TablePager({ page, pageSize, total, onPage, onPageSize, className }: TablePagerProps) {
  if (total === 0) return null;
  const t = ui.common.pager;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <div className="flex min-h-[34px] items-center gap-2 text-[13px] text-muted-foreground">
        {total > PAGE_SIZES[0] && (
        <>
        <span>{t.rowsPerPage}</span>
        <div className="w-[84px]">
          <Select mayOpenUp aria-label={t.rowsPerPage} value={String(pageSize)} onChange={(e) => onPageSize(Number(e.target.value))}>
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </div>
        </>
        )}
        <span className="tabular-nums">{t.showingRange(from, to, total)}</span>
      </div>
      <Pagination page={page} pageCount={pageCount} onPageChange={onPage} labels={{ previous: t.previous, next: t.next, page: t.page }} />
    </div>
  );
}

/**
 * Render-prop wrapper for a table: pages `rows` and puts the pager under the
 * table. Holds its own state, so it can sit after a page's early returns.
 */
export function PagedRows<T>({
  rows,
  resetKey,
  children,
  className,
}: {
  rows: readonly T[];
  resetKey?: unknown;
  children: (pageRows: T[]) => ReactNode;
  className?: string;
}) {
  const { pageRows, pager } = usePaged(rows, resetKey);
  return (
    <div className={cn('flex min-w-0 flex-col gap-3', className)}>
      {children(pageRows)}
      <TablePager {...pager} />
    </div>
  );
}
