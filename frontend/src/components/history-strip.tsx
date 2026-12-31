import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
import { StatusBadge } from './status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { PagedRows } from './ui/table-pager';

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
  const c = ui.finding.history.columns;
  return (
    <PagedRows rows={entries}>
      {(pageRows) => (
        <Table className={className}>
          <TableHeader>
            <TableRow>
              <TableHead>{c.round}</TableHead>
              <TableHead>{c.date}</TableHead>
              <TableHead>{c.status}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map((e) => (
              <TableRow key={e.roundId} aria-current={e.current ? 'true' : undefined}>
                <TableCell className="font-mono text-[13px]">
                  {e.to ? (
                    <Link to={e.to} className="inline-block py-0.5 text-foreground underline underline-offset-4">
                      {e.label}
                    </Link>
                  ) : (
                    e.label
                  )}
                  {e.current && <span className="sr-only"> ({ui.finding.history.current})</span>}
                </TableCell>
                <TableCell className="text-muted-foreground">{e.date ?? ''}</TableCell>
                <TableCell>
                  <StatusBadge status={e.status} reopened={e.reopened} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </PagedRows>
  );
}
