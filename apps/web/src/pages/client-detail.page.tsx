import { useQuery } from '@tanstack/react-query';
import { Link, useParams, Navigate } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { api } from '../lib/api';
import type { Client, EngagementListItem } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  if (!id) return <Navigate to="/clients" replace />;

  const client = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.get<Client[]>('/clients'),
    select: (list) => list.find((c) => c.id === id) ?? null,
  });

  const engagements = useQuery({
    queryKey: ['engagements'],
    queryFn: () => api.get<EngagementListItem[]>('/engagements'),
    select: (list) => list.filter((e) => e.client.id === id),
  });

  return (
    <div className="p-8 space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <Link to="/clients" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
            <ArrowLeft className="h-3 w-3" /> Clients
          </Link>
          <h1 className="font-display text-3xl font-semibold mt-1">
            {client.data?.name ?? 'Client'}
          </h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm">
            {client.data?.shortCode}
          </p>
        </div>
        <Button asChild>
          <Link to={`/engagements/new?clientId=${id}`}>
            <Plus className="h-4 w-4 mr-2" />
            New engagement
          </Link>
        </Button>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Engagements</CardTitle>
        </CardHeader>
        <CardContent>
          {engagements.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {engagements.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">No engagements for this client yet.</p>
          )}
          {engagements.data && engagements.data.length > 0 && (
            <div className="divide-y">
              {engagements.data.map((e) => (
                <div key={e.id} className="py-3 flex items-center justify-between">
                  <div>
                    <Link to={`/engagements/${e.id}`} className="font-medium hover:text-primary">
                      {e.title}
                    </Link>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {e.targetName} · {e.environment}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {e._count.rounds} rounds · {e._count.findings} findings
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
