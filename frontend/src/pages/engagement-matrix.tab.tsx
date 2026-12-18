import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';

type MatrixCell = {
  roundLabel: string;
  roundId: string;
  status: string | null;
};

type MatrixRow = {
  code: string;
  title: string;
  severity: string;
  firstSeenRoundLabel: string;
  cells: MatrixCell[];
};

type MatrixVM = {
  engagementId: string;
  rounds: { id: string; label: string; seq: number; status: string }[];
  rows: MatrixRow[];
};

/**
 * Status matrix — every finding in the engagement on the vertical, every
 * round on the horizontal, the snapshot status in each cell. "—" means the
 * finding did not exist in that round yet (null status); the server
 * carries the distinction so the UI shows "never found" rather than
 * misreading the gap as Closed.
 */
export function MatrixTab({ engagementId }: { engagementId: string }) {
  const q = useQuery({
    queryKey: ['matrix', engagementId],
    queryFn: () => api.get<MatrixVM>(`/engagements/${engagementId}/matrix`),
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground p-8">Loading…</p>;
  if (q.isError) return <p className="text-sm text-destructive p-8">Matrix unavailable.</p>;
  if (!q.data) return null;

  const { rounds, rows } = q.data;

  if (rounds.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-sm text-muted-foreground">
          No rounds yet. Create one from the round selector.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Status matrix</CardTitle>
        <p className="text-xs text-muted-foreground">
          {rows.length} finding{rows.length === 1 ? '' : 's'} across {rounds.length} round
          {rounds.length === 1 ? '' : 's'}. “—” means the finding did not exist in that round.
        </p>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y bg-muted/40">
              <th className="sticky left-0 bg-muted/40 text-left py-2 pl-4 pr-3 font-medium w-16">
                Code
              </th>
              <th className="text-left py-2 px-3 font-medium min-w-[280px]">Title</th>
              <th className="text-left py-2 px-3 font-medium w-28">Severity</th>
              <th className="text-left py-2 px-3 font-medium w-24">First seen</th>
              {rounds.map((r) => (
                <th key={r.id} className="text-left py-2 px-3 font-medium min-w-[140px]">
                  <div className="flex items-center gap-1">
                    <span>{r.label}</span>
                    {r.status === 'issued' && (
                      <span className="text-[10px] uppercase text-muted-foreground font-mono">
                        issued
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.code} className="border-b hover:bg-muted/20">
                <td className="sticky left-0 bg-background py-2 pl-4 pr-3 font-mono text-xs">
                  {row.code}
                </td>
                <td className="py-2 px-3 truncate max-w-[480px]">{row.title}</td>
                <td className="py-2 px-3">
                  <SeverityBadge severity={row.severity} />
                </td>
                <td className="py-2 px-3 text-xs text-muted-foreground">
                  {row.firstSeenRoundLabel}
                </td>
                {row.cells.map((c) => (
                  <td key={c.roundId} className={cn('py-2 px-3')}>
                    {c.status ? (
                      <StatusBadge status={c.status} />
                    ) : (
                      <span className="text-muted-foreground font-mono text-xs">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={4 + rounds.length}
                  className="p-8 text-sm text-muted-foreground text-center"
                >
                  No findings in this engagement yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
