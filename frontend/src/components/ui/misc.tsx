import * as React from 'react';
import { cn } from '../../lib/utils';

/** Skeleton (LC23): mirrors the final layout while data loads. */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden="true" className={cn('sk', className)} style={style} />;
}

/** Table-shaped skeleton for any list whose columns are known. */
export function TableSkeleton({ rows = 4, label }: { rows?: number; label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2 p-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 flex-[3]" />
          <Skeleton className="h-4 flex-1" />
        </div>
      ))}
    </div>
  );
}

/** Progress (LC25): 8px track, accent fill. */
export function Progress({ value, label, className }: { value: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('h-2 rounded bg-muted', className)}
    >
      <div className="h-2 rounded bg-primary transition-[width]" style={{ width: `${v}%` }} />
    </div>
  );
}

/** Separator (LC41). */
export function Separator({ className }: { className?: string }) {
  return <div role="separator" className={cn('h-px bg-border', className)} />;
}

/** Table wrapper (LC29): scrolls inside its card below the container width. */
export function Table({
  children,
  className,
  minWidth = 640,
}: {
  children: React.ReactNode;
  className?: string;
  minWidth?: number;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('t', className)} style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}
