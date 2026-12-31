import * as React from 'react';
import { useStackLabels } from './use-stack-labels';
import { cn } from '../../lib/utils';

// Table (shadcn layout): a styled <table> with header, body, row and cell parts.
// On phones and tablets each row becomes a block of "label  value" lines (`.stack-table`
// in globals.css), so nothing is cut off or needs sideways scrolling.
export const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => {
    const wrap = useStackLabels();
    return (
      <div ref={wrap} className="stack-table relative w-full overflow-x-auto rounded-lg border border-border bg-card">
        <table ref={ref} className={cn('w-full caption-bottom text-sm', className)} {...props} />
      </div>
    );
  },
);
Table.displayName = 'Table';

export const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <thead ref={ref} className={cn('[&_tr]:border-b', className)} {...props} />,
);
TableHeader.displayName = 'TableHeader';

export const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <tbody ref={ref} className={cn('[&_tr:last-child]:border-0', className)} {...props} />,
);
TableBody.displayName = 'TableBody';

export const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr ref={ref} className={cn('border-b border-border transition-colors hover:bg-[rgb(var(--tint))]', className)} {...props} />
  ),
);
TableRow.displayName = 'TableRow';

export const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, scope = 'col', ...props }, ref) => {
    const isRowHeader = scope === 'row';
    return (
      <th
        ref={ref}
        scope={scope}
        className={cn(
          'px-3 py-2.5 text-left align-middle text-xs font-semibold tracking-wide text-muted-foreground',
          // Column headers get the header band; row headers are body cells and stay plain.
          isRowHeader ? 'font-medium normal-case text-sm text-foreground' : 'whitespace-nowrap bg-th uppercase first:rounded-tl-lg last:rounded-tr-lg',
          className,
        )}
        {...props}
      />
    );
  },
);
TableHead.displayName = 'TableHead';

export const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => <td ref={ref} className={cn('px-3 py-3 align-middle', className)} {...props} />,
);
TableCell.displayName = 'TableCell';
