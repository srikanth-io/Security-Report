// Clients — v2 design (Dec 2026 refresh).
// Header: title + CTA. Table layout: Name · Code · Engagements · Last report
// · row-actions kebab. Search is still on the table, moved inline with the
// header so the card can own just the table.
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { codeToText, cn } from '../lib/utils';
import type { Client } from '../lib/types';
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
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Clients</h1>
          <p className="text-sm text-muted-foreground">Organisations you test for.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative hidden w-56 md:block">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name or code"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9"
            />
          </div>
          <Button onClick={() => setMode({ kind: 'create' })}>
            <Plus className="h-4 w-4 mr-2" />
            Add client
          </Button>
        </div>
      </header>

      <section className="rounded-lg border bg-card p-2">
        {q.isLoading && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
        {q.isError && <p className="p-6 text-sm text-destructive">Couldn't load clients.</p>}
        {q.data?.length === 0 && (
          <div className="py-16 text-center text-muted-foreground">
            <p className="text-sm">No clients yet.</p>
            <Button className="mt-4" onClick={() => setMode({ kind: 'create' })}>
              <Plus className="h-4 w-4 mr-2" />
              Add your first client
            </Button>
          </div>
        )}
        {filtered.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <Th className="w-[34%]">Name</Th>
                  <Th className="w-[14%]">Code</Th>
                  <Th className="w-[16%]">Engagements</Th>
                  <Th className="w-[22%]">Last report</Th>
                  <Th className="w-[14%]" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((c, idx) => (
                  <tr key={c.id} className={cn(idx === filtered.length - 1 && 'last-row')}>
                    <Td className="font-medium">
                      <Link to={`/clients/${c.id}`} className="hover:underline">
                        {c.name}
                      </Link>
                    </Td>
                    <Td>
                      <span className="font-mono text-[13px]">{c.shortCode}</span>
                    </Td>
                    <Td>{c._count?.engagements ?? 0}</Td>
                    <Td className="text-[13px] text-muted-foreground">—</Td>
                    <Td className="text-right">
                      <RowActions
                        onEdit={() => setMode({ kind: 'edit', client: c })}
                        onDelete={() => setMode({ kind: 'delete', client: c })}
                      />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-label="Row actions"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground hover:bg-accent/60"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-10 mt-1 w-40 overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent/60"
          >
            <Pencil className="h-4 w-4" />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      className={cn(
        'border-b border-border px-3 py-2.5 text-left text-[13px] font-medium text-muted-foreground',
        className,
      )}
    >
      {children}
    </th>
  );
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <td className={cn('border-b border-border px-3 py-2.5 align-middle text-sm', className)}>
      {children}
    </td>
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
