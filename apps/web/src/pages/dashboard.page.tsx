import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Link } from 'react-router-dom';
import { SeverityBadge } from '../components/severity-badge';

type EngagementListItem = {
  id: string;
  title: string;
  targetName: string;
  classification: string;
  client: { id: string; name: string; shortCode: string };
  _count: { rounds: number; findings: number };
};

export function DashboardPage() {
  const engagements = useQuery({
    queryKey: ['engagements'],
    queryFn: () => api.get<EngagementListItem[]>('/engagements'),
  });

  return (
    <div className="p-8 space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold">Dashboard</h1>
          <p className="text-muted-foreground mt-1">Engagements in progress and recent reports.</p>
        </div>
        <Button asChild>
          <Link to="/engagements/new">New engagement</Link>
        </Button>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard label="Engagements" value={engagements.data?.length ?? '—'} />
        <StatCard
          label="Active rounds"
          value={engagements.data?.reduce((n, e) => n + (e._count?.rounds ?? 0), 0) ?? '—'}
        />
        <StatCard
          label="Total findings"
          value={engagements.data?.reduce((n, e) => n + (e._count?.findings ?? 0), 0) ?? '—'}
        />
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle>Engagements</CardTitle>
          </CardHeader>
          <CardContent>
            {engagements.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {engagements.isError && (
              <p className="text-sm text-destructive">Couldn't load engagements.</p>
            )}
            {engagements.data?.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <p className="text-sm">No engagements yet.</p>
                <Button asChild className="mt-4">
                  <Link to="/engagements/new">Create your first engagement</Link>
                </Button>
              </div>
            )}
            {engagements.data && engagements.data.length > 0 && (
              <div className="divide-y">
                {engagements.data.map((e) => (
                  <div key={e.id} className="flex items-center justify-between py-3">
                    <div>
                      <Link to={`/engagements/${e.id}`} className="font-medium hover:text-primary">
                        {e.title}
                      </Link>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {e.client?.name} · {e.targetName}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <SeverityBadge severity={e.classification} className="bg-muted text-foreground" />
                      <div className="text-xs text-muted-foreground w-32 text-right">
                        {e._count?.rounds ?? 0} rounds · {e._count?.findings ?? 0} findings
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardHeader>
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="font-display text-3xl font-semibold">{value}</div>
      </CardHeader>
    </Card>
  );
}
