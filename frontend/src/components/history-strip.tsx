import { Link } from 'react-router-dom';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';
import { StatusBadge } from './status-badge';

// History strip (LC35): one row per round the finding has a snapshot in —
// round label, date, status. Renders nothing when there is no history.
export type HistoryEntry = {
  roundId: string;
  label: string;
  /** Already formatted; left out when the round has no date yet. */
  date?: string;
  status: string;
  reopened?: boolean;
  current?: boolean;
  /** Where the round label links to, e.g. the finding in that round. */
  to?: string;
};

export function HistoryStrip({ entries, className }: { entries: HistoryEntry[]; className?: string }) {
  if (entries.length === 0) return null;
  return (
    <ol className={cn('m-0 flex min-w-0 list-none flex-col gap-2 p-0', className)}>
      {entries.map((e) => (
        <li
          key={e.roundId}
          aria-current={e.current ? 'true' : undefined}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <span className={cn('font-mono text-[13px]', e.current && 'font-medium')}>
            {e.to ? (
              <Link to={e.to} className="text-foreground underline underline-offset-4">
                {e.label}
              </Link>
            ) : (
              e.label
            )}
            {e.current && <span className="sr-only"> ({ui.finding.history.current})</span>}
          </span>
          {e.date && <span className="text-xs text-muted-foreground">{e.date}</span>}
          <StatusBadge status={e.status} reopened={e.reopened} />
        </li>
      ))}
    </ol>
  );
}
