import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../lib/api';
import type { EngagementListItem } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useState } from 'react';

export function EngagementsPage() {
  const [search, setSearch] = useState('');
  const q = useQuery({
    queryKey: ['engagements'],
    queryFn: () => api.get<EngagementListItem[]>('/engagements'),
  });

  const filtered = (q.data ?? []).filter((e) => {
    const s = search.trim().toLowerCase();
    return !s ||
      e.title.toLowerCase().includes(s) ||
      e.targetName.toLowerCase().includes(s) ||
      e.client.name.toLowerCase().includes(s);
  });

  return (
    <div className="p-8 space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold">Engagements</h1>
          <p className="text-muted-foreground mt-1">All engagements across every client.</p>
        </div>
        <Button asChild>
          <Link to="/engagements/new">
            <Plus className="h-4 w-4 mr-2" />
            New engagement
          </Link>
        </Button>
      </header>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-xl">All engagements</CardTitle>
            <Input
              placeholder="Search by title, target, client"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {q.data?.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-sm">No engagements yet.</p>
              <Button className="mt-4" asChild>
                <Link to="/engagements/new">Create your first engagement</Link>
              </Button>
            </div>
          )}
          {filtered.length > 0 && (
            <div className="divide-y">
              {filtered.map((e) => (
                <div key={e.id} className="py-3 flex items-center justify-between">
                  <div>
                    <Link to={`/engagements/${e.id}`} className="font-medium hover:text-primary">
                      {e.title}
                    </Link>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {e.client.name} · {e.targetName} · {e.environment}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-xs px-2 py-0.5 rounded bg-muted text-foreground">
                      {e.classification}
                    </span>
                    <div className="text-xs text-muted-foreground w-32 text-right">
                      {e._count.rounds} rounds · {e._count.findings} findings
                    </div>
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
