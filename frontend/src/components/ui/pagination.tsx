import { ChevronLeft, ChevronRight } from '../icons';
import { cn } from '../../lib/utils';
import { Button } from './button';

// Numbered pager: Previous, page numbers with ellipses, Next. Controlled by
// the caller: `page` is 1-based and `pageCount` is the number of pages.
export function Pagination({
  page,
  pageCount,
  onPageChange,
  labels,
  className,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  labels: { previous: string; next: string; page: (n: number) => string };
  className?: string;
}) {
  const pages = pageWindow(page, pageCount);
  return (
    <nav aria-label="Pagination" className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <Button variant="outline" size="icon-sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label={labels.previous}>
        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
      </Button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="px-1.5 text-muted-foreground">…</span>
        ) : (
          <Button
            key={p}
            variant={p === page ? 'default' : 'outline'}
            size="sm"
            aria-current={p === page ? 'page' : undefined}
            aria-label={labels.page(p)}
            onClick={() => onPageChange(p)}
            className={cn('min-w-9', p === page ? 'font-bold hover:bg-raised' : 'font-medium text-muted-foreground')}
          >
            {p}
          </Button>
        ),
      )}
      <Button variant="outline" size="icon-sm" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} aria-label={labels.next}>
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </Button>
    </nav>
  );
}

// 1 … 4 5 6 … 12, always including first and last page.
function pageWindow(page: number, count: number): Array<number | '…'> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const out: Array<number | '…'> = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(count - 1, page + 1);
  if (start > 2) out.push('…');
  for (let p = start; p <= end; p++) out.push(p);
  if (end < count - 1) out.push('…');
  out.push(count);
  return out;
}
