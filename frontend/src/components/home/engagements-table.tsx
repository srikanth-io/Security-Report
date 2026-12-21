import { Link, useNavigate } from 'react-router-dom';
import { ui } from '@vapt/content';
import { Skeleton } from '../ui/misc';
import { Mono, Muted } from '../page';
import { SeverityBadge } from '../severity-badge';
import { RoundBadge } from '../status-badge';
import { COUNTED_SEVERITIES, type EngagementRow } from './use-engagement-rows';
import { optionLabel, relativeTime } from './format';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import { PagedRows } from '../ui/table-pager';

const t = ui.home.engagementTable;

type OptionalColumn = 'client' | 'environment' | 'liveFindings';

/** Rows with a timestamp first, newest on top; the rest keep the API order. */
export function sortByStamp(rows: EngagementRow[]): EngagementRow[] {
  return [...rows].sort((a, b) => (b.stamp ?? '').localeCompare(a.stamp ?? ''));
}

/**
 * Engagements table shared by the dashboard, the engagements list and the
 * client page. Round, status and counts come from each engagement's current
 * round. The Updated column is left out when no row has a timestamp.
 */
export function EngagementsTable({
  rows,
  columns,
  detailsLoading,
}: {
  rows: EngagementRow[];
  columns: OptionalColumn[];
  detailsLoading?: boolean;
}) {
  const show = (c: OptionalColumn) => columns.includes(c);
  const showUpdated = rows.some((r) => r.stamp);
  const pending = <Skeleton className="h-4 w-16" />;
  const navigate = useNavigate();

  return (
    <PagedRows rows={rows}>
      {(pageRows) => (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="w-[26%]">{t.engagement}</TableHead>
              {show('client') && <TableHead scope="col">{t.client}</TableHead>}
              {show('environment') && <TableHead scope="col">{t.environment}</TableHead>}
              <TableHead scope="col">{t.round}</TableHead>
              <TableHead scope="col">{t.status}</TableHead>
              {show('liveFindings') && <TableHead scope="col">{t.liveFindings}</TableHead>}
              {showUpdated && <TableHead scope="col">{t.updated}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map(({ engagement, round, counts, stamp }) => {
              const waiting = detailsLoading && !round;
              return (
                <TableRow
                  key={engagement.id}
                  className="cursor-pointer"
                  onClick={(e) => {
                    // The whole row opens the engagement; links and controls inside keep their own click.
                    if ((e.target as HTMLElement).closest('a,button,input,select,textarea')) return;
                    navigate(`/engagements/${engagement.id}`);
                  }}
                >
                  <TableHead scope="row" className="font-medium">
                    <Link to={`/engagements/${engagement.id}`}>{engagement.title}</Link>
                  </TableHead>
                  {show('client') && <TableCell>{engagement.client.name}</TableCell>}
                  {show('environment') && <TableCell>{optionLabel('environment', engagement.environment)}</TableCell>}
                  <TableCell>{waiting ? pending : round && <Mono>{round.label}</Mono>}</TableCell>
                  <TableCell>{waiting ? pending : round && <RoundBadge status={round.status} />}</TableCell>
                  {show('liveFindings') && (
                    <TableCell>
                      {waiting
                        ? pending
                        : round && (
                            <div className="flex items-center gap-1">
                              {COUNTED_SEVERITIES.map((s) => (
                                <SeverityBadge key={s} severity={s} count={counts[s]} />
                              ))}
                            </div>
                          )}
                    </TableCell>
                  )}
                  {showUpdated && (
                    <TableCell>
                      <Muted>{relativeTime(stamp)}</Muted>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </PagedRows>
  );
}
