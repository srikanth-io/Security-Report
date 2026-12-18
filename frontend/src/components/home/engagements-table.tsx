import { Link } from 'react-router-dom';
import { ui } from '@vapt/content';
import { Table, Skeleton } from '../ui/misc';
import { Mono, Muted } from '../page';
import { SeverityBadge } from '../severity-badge';
import { RoundBadge } from '../status-badge';
import { COUNTED_SEVERITIES, type EngagementRow } from './use-engagement-rows';
import { optionLabel, relativeTime } from './format';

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

  return (
    <Table>
      <thead>
        <tr>
          <th scope="col" className="w-[26%]">{t.engagement}</th>
          {show('client') && <th scope="col">{t.client}</th>}
          {show('environment') && <th scope="col">{t.environment}</th>}
          <th scope="col">{t.round}</th>
          <th scope="col">{t.status}</th>
          {show('liveFindings') && <th scope="col">{t.liveFindings}</th>}
          {showUpdated && <th scope="col">{t.updated}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ engagement, round, counts, stamp }) => {
          const waiting = detailsLoading && !round;
          return (
            <tr key={engagement.id}>
              <th scope="row" className="font-medium">
                <Link to={`/engagements/${engagement.id}`}>{engagement.title}</Link>
              </th>
              {show('client') && <td>{engagement.client.name}</td>}
              {show('environment') && <td>{optionLabel('environment', engagement.environment)}</td>}
              <td>{waiting ? pending : round && <Mono>{round.label}</Mono>}</td>
              <td>{waiting ? pending : round && <RoundBadge status={round.status} />}</td>
              {show('liveFindings') && (
                <td>
                  {waiting
                    ? pending
                    : round && (
                        <div className="flex items-center gap-1">
                          {COUNTED_SEVERITIES.map((s) => (
                            <SeverityBadge key={s} severity={s} count={counts[s]} />
                          ))}
                        </div>
                      )}
                </td>
              )}
              {showUpdated && (
                <td>
                  <Muted>{relativeTime(stamp)}</Muted>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
