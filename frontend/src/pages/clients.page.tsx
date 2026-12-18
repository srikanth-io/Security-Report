import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Client } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { useToast } from '../providers/toast.provider';

type Mode =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; client: Client }
  | { kind: 'delete'; client: Client };

export function ClientsPage() {
  const qc = useQueryClient();
  const { push } = useToast();
  const [mode, setMode] = useState<Mode>({ kind: 'closed' });
  const [search, setSearch] = useState('');

  const q = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.get<Client[]>('/clients'),
  });

  const filtered = (q.data ?? []).filter((c) => {
    const s = search.trim().toLowerCase();
    return !s || c.name.toLowerCase().includes(s) || c.shortCode.toLowerCase().includes(s);
  });

  return (
    <div className="p-8 space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold">Clients</h1>
          <p className="text-muted-foreground mt-1">Organisations you run engagements for.</p>
        </div>
        <Button onClick={() => setMode({ kind: 'create' })}>
          <Plus className="h-4 w-4 mr-2" />
          Add client
        </Button>
      </header>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-xl">All clients</CardTitle>
            <Input
              placeholder="Search by name or code"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
          </div>
        </CardHeader>
        <CardContent>
          {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {q.isError && <p className="text-sm text-destructive">Couldn't load clients.</p>}
          {q.data?.length === 0 && (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-sm">No clients yet.</p>
              <Button className="mt-4" onClick={() => setMode({ kind: 'create' })}>
                Add your first client
              </Button>
            </div>
          )}
          {filtered.length > 0 && (
            <div className="divide-y">
              {filtered.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-3">
                  <div>
                    <Link
                      to={`/clients/${c.id}`}
                      className="font-medium hover:text-primary"
                    >
                      {c.name}
                    </Link>
                    <div className="text-xs text-muted-foreground mt-0.5 font-mono">
                      {c.shortCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground mr-2">
                      {c._count?.engagements ?? 0} engagements
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => setMode({ kind: 'edit', client: c })}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setMode({ kind: 'delete', client: c })}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ClientFormDialog
        open={mode.kind === 'create' || mode.kind === 'edit'}
        initial={mode.kind === 'edit' ? mode.client : undefined}
        onClose={() => setMode({ kind: 'closed' })}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: ['clients'] });
          setMode({ kind: 'closed' });
        }}
      />

      <DeleteClientDialog
        open={mode.kind === 'delete'}
        client={mode.kind === 'delete' ? mode.client : null}
        onClose={() => setMode({ kind: 'closed' })}
        onDeleted={() => {
          qc.invalidateQueries({ queryKey: ['clients'] });
          push({ title: 'Client deleted' });
          setMode({ kind: 'closed' });
        }}
      />
    </div>
  );
}

function ClientFormDialog({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial?: Client;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [shortCode, setShortCode] = useState(initial?.shortCode ?? '');
  const [err, setErr] = useState<string | null>(null);

  // Reset whenever the dialog opens with a different (or no) client, so
  // stale values from the last edit don't flash in.
  useEffect(() => {
    if (open) {
      setName(initial?.name ?? '');
      setShortCode(initial?.shortCode ?? '');
      setErr(null);
    }
  }, [open, initial?.id, initial?.name, initial?.shortCode]);

  const m = useMutation({
    mutationFn: async () => {
      const body = { name, shortCode };
      return initial
        ? api.patch<Client>(`/clients/${initial.id}`, body)
        : api.post<Client>('/clients', body);
    },
    onSuccess: onSaved,
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      setErr(codeToText(code, 'Couldn’t save the client.'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit client' : 'Add client'}</DialogTitle>
          <DialogDescription>
            Pick a short code — it shows in the finding ID prefix and engagement labels.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); m.mutate(); }}
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="c-name">Name</Label>
            <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="c-shortCode">Short code</Label>
            <Input
              id="c-shortCode"
              value={shortCode}
              onChange={(e) => setShortCode(e.target.value.toUpperCase())}
              required
              pattern="[A-Z0-9]{2,8}"
              maxLength={8}
              className="font-mono uppercase"
              placeholder="ACME"
            />
            <p className="text-xs text-muted-foreground">2–8 uppercase letters or digits.</p>
          </div>
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          <DialogFooter>
            <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteClientDialog({
  open,
  client,
  onClose,
  onDeleted,
}: {
  open: boolean;
  client: Client | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { push } = useToast();
  const [err, setErr] = useState<string | null>(null);

  const m = useMutation({
    mutationFn: async () => api.del(`/clients/${client!.id}`),
    onSuccess: onDeleted,
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      const text = codeToText(code, 'Couldn’t delete this client.');
      setErr(text);
      push({ title: 'Delete failed', description: text, variant: 'destructive' });
    },
  });

  if (!client) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete client?</DialogTitle>
          <DialogDescription>
            Removes {client.name} and every engagement (and its rounds, findings, evidence) under it.
            Issued rounds block the delete.
          </DialogDescription>
        </DialogHeader>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" disabled={m.isPending} onClick={() => m.mutate()}>
            {m.isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

