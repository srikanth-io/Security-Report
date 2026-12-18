import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Table, TableSkeleton } from '../../components/ui/misc';
import { EmptyState, ErrorState, Mono, Muted, PageHeader } from '../../components/page';
import { errorText, formatDateTime } from './util';

// Audit log (L06g): one row per write, newest first, cursor-paged.
const t = ui.settings.audit;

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

type AuditPage = { items: AuditEntry[]; nextCursor: string | null };

function statusClass(status: number): string {
  if (status >= 500) return 'text-sev-critical';
  if (status >= 400) return 'text-sev-medium';
  return '';
}

export function AuditSection() {
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [prev, setPrev] = useState<(string | undefined)[]>([]);

  const q = useQuery({
    queryKey: ['audit', cursor ?? 'first'],
    queryFn: () => api.get<AuditPage>(`/audit?limit=50${cursor ? `&cursor=${cursor}` : ''}`),
  });

  const rows = q.data?.items ?? [];
  const hasPrev = prev.length > 0;
  const hasNext = !!q.data?.nextCursor;

  return (
    <>
      <PageHeader size="sm" title={t.title} subtitle={t.description} />

      {q.isLoading ? (
        <Card className="p-2.5">
          <TableSkeleton rows={8} label={t.loading} />
        </Card>
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<History aria-hidden="true" />} title={t.empty} />
      ) : (
        <Card className="p-2.5">
          <Table minWidth={760}>
            <thead>
              <tr>
                <th scope="col">{t.columns.time}</th>
                <th scope="col">{t.columns.actor}</th>
                <th scope="col">{t.columns.action}</th>
                <th scope="col">{t.columns.entity}</th>
                <th scope="col">{t.columns.request}</th>
                <th scope="col">{t.columns.status}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="whitespace-nowrap font-normal">
                    <Muted>{formatDateTime(r.at)}</Muted>
                  </th>
                  <td>{r.actorUsername}</td>
                  <td>
                    <Badge tone={r.statusCode >= 500 ? 'crit' : r.statusCode >= 400 ? 'med' : 'neutral'}>
                      {r.action}
                    </Badge>
                  </td>
                  <td>
                    {r.entity && (
                      <Mono className="break-all">{[r.entity, r.entityId].filter(Boolean).join(' · ')}</Mono>
                    )}
                  </td>
                  <td>
                    <Mono className="break-all">
                      {r.method} {r.path}
                    </Mono>
                  </td>
                  <td>
                    <Mono className={cn(statusClass(r.statusCode))}>{r.statusCode}</Mono>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      {(rows.length > 0 || hasPrev) && !q.isLoading && !q.isError && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Muted>{t.showing(rows.length)}</Muted>
          {(hasPrev || hasNext) && (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={!hasPrev}
                onClick={() => {
                  setCursor(prev[prev.length - 1]);
                  setPrev(prev.slice(0, -1));
                }}
              >
                {ui.common.actions.previous}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!hasNext}
                onClick={() => {
                  setPrev([...prev, cursor]);
                  setCursor(q.data?.nextCursor ?? undefined);
                }}
              >
                {ui.common.actions.next}
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
