// Checklist builder: the company's own checklists. `?checklist=<id>` (or
// `?checklist=new`) opens the editor as a sub-page. There are no built-in
// checklists (removed 2026-12-23).
import { useKeptDraft } from '../lib/kept-draft';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy, ListChecks, Plus, Trash2, Check, Eye, Upload } from '../components/icons';
import { ui } from '@security-report/content';
import { ApiError, api } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import { ENUM_KINDS, cleanItem, reconApi, type Checklist, type ChecklistItem, type ChecklistSummary, type EnumKind } from '../lib/recon';
import { useToast } from '../providers/toast.provider';
import { Button } from '../components/ui/button';
import { REVEAL_GROUP, RevealText } from '../components/ui/reveal-text';
import { Card, SectionCard } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Select } from '../components/ui/select';
import { Skeleton } from '../components/ui/misc';
import { GripDots } from '../components/ui/grip-dots';
import { startDragPreview } from '../lib/drag-preview';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { EmptyState, ErrorState, Field, Muted, Page, PageHeader, Stack } from '../components/page';
import { PageLoader } from '../components/math-loader';
import { ImportChecklistDialog } from './checklists/import-checklist-dialog';

const t = ui.recon.checklists;
const e = t.editor;
const errText = (err: unknown) => codeToText(err instanceof ApiError ? err.code : null, ui.common.state.genericError);

export function ChecklistsPage() {
  const [params, setParams] = useSearchParams();
  const open = params.get('checklist');
  if (open) return <ChecklistEditor id={open === 'new' ? null : open} />;
  return <ChecklistList onOpen={(id) => setParams({ checklist: id })} />;
}

// ------------------------------------------------------------- list

function ChecklistList({ onOpen }: { onOpen: (id: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const listQ = useQuery({ queryKey: ['checklists'], queryFn: reconApi.checklists });
  const [removing, setRemoving] = useState<ChecklistSummary | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const duplicate = useMutation({
    mutationFn: (c: ChecklistSummary) =>
      api.post<Checklist>(`/checklists/duplicateChecklist/${c.id}`, { name: t.duplicateName(c.name) }),
    onSuccess: (c) => {
      toast.success(t.duplicated, c.name);
      qc.invalidateQueries({ queryKey: ['checklists'] });
      onOpen(c.id);
    },
    onError: (err) => toast.error(errText(err)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/checklists/deleteChecklist/${id}`),
    onSuccess: () => {
      toast.success(t.removed);
      setRemoving(null);
      qc.invalidateQueries({ queryKey: ['checklists'] });
    },
    onError: (err) => toast.error(errText(err)),
  });

  const actions = (
    <div className="flex items-center gap-2">
      <Button size="icon" variant="outline" aria-label={t.import.action} onClick={() => setImportOpen(true)}>
        <Upload aria-hidden="true" />
      </Button>
      <Button size="icon" aria-label={t.create} onClick={() => onOpen('new')}>
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <Page crumbs={[ui.common.crumbs.home, ui.common.crumbs.checklists]}>
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} actions={actions} />
        {listQ.isLoading ? (
          <div role="status" aria-label={t.loading} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-[var(--section-gap)]">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-[150px] rounded-2xl" />
            ))}
          </div>
        ) : listQ.isError ? (
          <ErrorState onRetry={() => listQ.refetch()} />
        ) : !listQ.data?.length ? (
          <EmptyState size="lg" icon={<ListChecks aria-hidden="true" />} title={t.empty} body={t.emptyBody} />
        ) : (
          <div className="m-stagger grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-[var(--section-gap)]">
            {listQ.data.map((c) => (
              <Card key={c.id} className="m-lift flex flex-col gap-3 p-card">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpen(c.id)}
                    className="min-h-6 min-w-0 text-left font-display text-[15px] font-semibold leading-snug hover:underline"
                  >
                    {c.name}
                  </button>
                </div>
                <Muted className="text-[13px]">{c.framework}</Muted>
                {c.description && <p className="m-0 line-clamp-2 text-[13px] text-muted-foreground">{c.description}</p>}
                <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                  <span className="text-[13px] font-medium">{t.items(c.itemCount)}</span>
                  <div className="flex gap-1">
                    <Button aria-label={t.edit} variant="outline" size="icon-sm" onClick={() => onOpen(c.id)}>
                      <Eye aria-hidden="true" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t.duplicate} onClick={() => duplicate.mutate(c)} disabled={duplicate.isPending}>
                      <Copy aria-hidden="true" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t.remove} onClick={() => setRemoving(c)}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Stack>
      <ImportChecklistDialog open={importOpen} onOpenChange={setImportOpen} onImported={onOpen} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t.removeTitle}
        description={t.removeBody}
        confirmLabel={ui.common.actions.delete}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </Page>
  );
}

// ------------------------------------------------------------- editor

const blankItem = (n: number): ChecklistItem => ({ code: `TC-${String(n).padStart(2, '0')}`, title: '' });

function ChecklistEditor({ id }: { id: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['checklist', id], queryFn: () => reconApi.checklist(id!), enabled: !!id });
  const [name, setName] = useState('');
  const [framework, setFramework] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<ChecklistItem[]>(() => (id ? [] : [blankItem(1)]));
  // Drag to reorder: the grip arms its card so the fields keep text selection.
  const [armed, setArmed] = useState<number | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const kept = useKeptDraft({
    key: `checklist:${id ?? 'new'}`,
    ready: !id || !!q.data,
    value: { name, framework, description, items },
    restore: (v) => {
      setName(v.name);
      setFramework(v.framework);
      setDescription(v.description);
      setItems(v.items);
    },
  });
  useEffect(() => {
    if (!q.data) return;
    const stored = { name: q.data.name, framework: q.data.framework, description: q.data.description ?? '', items: q.data.items };
    setName(stored.name);
    setFramework(stored.framework);
    setDescription(stored.description);
    setItems(stored.items);
    kept.saved(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const valid = name.trim() && framework.trim() && items.length > 0 && items.every((it) => it.code.trim() && it.title.trim());

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), framework: framework.trim(), description: description.trim() || undefined, items: items.map(cleanItem) };
      return id ? api.put<Checklist>(`/checklists/updateChecklist/${id}`, body) : api.post<Checklist>('/checklists/createChecklist', body);
    },
    onSuccess: (c) => {
      kept.saved({ name, framework, description, items });
      toast.success(e.saved, c.name);
      qc.invalidateQueries({ queryKey: ['checklists'] });
      qc.setQueryData(['checklist', c.id], c);
      if (!id) navigate(`/checklists?checklist=${c.id}`, { replace: true });
    },
    onError: (err) => toast.error(errText(err)),
  });
  const duplicate = useMutation({
    mutationFn: () => api.post<Checklist>(`/checklists/duplicateChecklist/${id}`, { name: t.duplicateName(name) }),
    onSuccess: (c) => {
      toast.success(t.duplicated, c.name);
      qc.invalidateQueries({ queryKey: ['checklists'] });
      navigate(`/checklists?checklist=${c.id}`);
    },
    onError: (err) => toast.error(errText(err)),
  });

  const back = { to: '/checklists', label: e.back };
  const crumbs = [ui.common.crumbs.home, ui.common.crumbs.checklists, id ? name || '…' : e.newTitle];
  if (id && q.isLoading) {
    return (
      <Page back={back} crumbs={crumbs}>
        <PageLoader label={t.loading} />
      </Page>
    );
  }
  if (id && q.isError) {
    return (
      <Page back={back} crumbs={crumbs}>
        <ErrorState onRetry={() => q.refetch()} />
      </Page>
    );
  }

  const patch = (i: number, p: Partial<ChecklistItem>) => setItems((list) => list.map((it, j) => (j === i ? { ...it, ...p } : it)));
  const endDrag = () => {
    setArmed(null);
    setDragFrom(null);
    setDragOver(null);
  };
  const moveTo = (from: number, to: number) =>
    setItems((list) => {
      if (from === to) return list;
      const next = [...list];
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });

  const move = (i: number, d: -1 | 1) =>
    setItems((list) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });

  const actions = (
    <div className="flex items-center gap-2">
      {id && (
        <Button size="icon" variant="outline" aria-label={t.duplicate} onClick={() => duplicate.mutate()} disabled={duplicate.isPending}>
          <Copy aria-hidden="true" />
        </Button>
      )}
      <Button size="icon" aria-label={e.save} onClick={() => save.mutate()} disabled={!valid || save.isPending}>
        <Check aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <Page back={back} crumbs={crumbs}>
      <Stack>
        <PageHeader title={id ? e.editTitle : e.newTitle} subtitle={id ? name : undefined} actions={actions} />
        <SectionCard>
          <fieldset className="m-0 grid gap-4 border-0 p-0 sm:grid-cols-2">
            <Field label={e.name} htmlFor="cl-name">
              <Input id="cl-name" value={name} onChange={(ev) => setName(ev.target.value)} maxLength={120} />
            </Field>
            <Field label={e.framework} htmlFor="cl-framework">
              <Input id="cl-framework" value={framework} onChange={(ev) => setFramework(ev.target.value)} placeholder={e.frameworkPlaceholder} maxLength={80} />
            </Field>
            <Field label={e.description} htmlFor="cl-desc" className="sm:col-span-2">
              <Textarea id="cl-desc" rows={2} value={description} onChange={(ev) => setDescription(ev.target.value)} maxLength={1000} />
            </Field>
          </fieldset>
        </SectionCard>

        <SectionCard
          title={e.itemsTitle}
          description={e.itemsHint}
          action={
            <Button aria-label={e.addItem} variant="outline" size="icon-sm" onClick={() => setItems((l) => [...l, blankItem(l.length + 1)])}>
              <Plus aria-hidden="true" />
            </Button>
          }
        >
          {items.length === 0 ? (
            <Muted>{e.noItems}</Muted>
          ) : (
            <ol className="m-stagger m-0 flex list-none flex-col gap-3 p-0">
              {items.map((it, i) => (
                <li
                  key={it.id ?? i}
                  draggable={armed === i}
                  onDragStart={(ev) => {
                    ev.dataTransfer.effectAllowed = 'move';
                    ev.dataTransfer.setData('text/plain', String(i));
                    startDragPreview(ev);
                    setDragFrom(i);
                  }}
                  onDragOver={(ev) => {
                    if (dragFrom === null) return;
                    ev.preventDefault();
                    ev.dataTransfer.dropEffect = 'move';
                    if (dragOver !== i) setDragOver(i);
                  }}
                  onDrop={(ev) => {
                    ev.preventDefault();
                    if (dragFrom !== null) moveTo(dragFrom, i);
                    endDrag();
                  }}
                  onDragEnd={endDrag}
                  className={cn(
                    'tile rounded-xl p-3 transition-[opacity,box-shadow] duration-200',
                    dragFrom === i && 'opacity-50',
                    dragFrom !== null && dragOver === i && dragFrom !== i && 'bg-muted',
                  )}
                >
                    <div className="-mr-1 -mt-1 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          aria-label={e.dragItem}
                          data-reveal=""
                          tabIndex={-1}
                          onPointerDown={() => setArmed(i)}
                          onPointerUp={() => dragFrom === null && setArmed(null)}
                          className={`${REVEAL_GROUP} -ml-1 flex h-7 min-w-6 cursor-grab items-center justify-center rounded px-1 text-[13px] font-medium text-muted-foreground hover:bg-muted active:cursor-grabbing`}
                        >
                          <GripDots />
                          <RevealText textClassName="pl-1">{e.dragItem}</RevealText>
                        </button>
                      <div className="flex gap-1">
                      <Button variant="ghost" size="icon-sm" aria-label={e.moveUp} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={e.moveDown} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={e.removeItem} className="text-destructive hover:bg-raised hover:text-destructive" onClick={() => setItems((l) => l.filter((_, j) => j !== i))}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                      </div>
                    </div>
                  <fieldset className="m-0 grid gap-3 border-0 p-0 md:grid-cols-[120px_1fr_200px]">
                    <Field label={e.code} htmlFor={`cl-code-${i}`}>
                      <Input id={`cl-code-${i}`} mono value={it.code} onChange={(ev) => patch(i, { code: ev.target.value })} maxLength={32} />
                    </Field>
                    <Field label={e.caseTitle} htmlFor={`cl-title-${i}`}>
                      <Input id={`cl-title-${i}`} value={it.title} onChange={(ev) => patch(i, { title: ev.target.value })} maxLength={200} />
                    </Field>
                    <Field label={e.appliesTo} htmlFor={`cl-applies-${i}`}>
                      <Select
                        id={`cl-applies-${i}`}
                        value={it.appliesTo ?? ''}
                        onChange={(ev) => patch(i, { appliesTo: (ev.target.value || null) as EnumKind | null })}
                      >
                        <option value="">{e.appliesNone}</option>
                        {ENUM_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {ui.recon.kindOne[k]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={e.category} htmlFor={`cl-cat-${i}`}>
                      <Input id={`cl-cat-${i}`} value={it.category ?? ''} onChange={(ev) => patch(i, { category: ev.target.value })} maxLength={120} />
                    </Field>
                    <Field label={e.owasp} htmlFor={`cl-owasp-${i}`}>
                      <Input id={`cl-owasp-${i}`} mono value={it.owaspRef ?? ''} onChange={(ev) => patch(i, { owaspRef: ev.target.value })} maxLength={40} />
                    </Field>
                    <Field label={e.phase} htmlFor={`cl-phase-${i}`} hint={i === 0 ? e.phaseHint : undefined}>
                      <Input id={`cl-phase-${i}`} value={it.phase ?? ''} onChange={(ev) => patch(i, { phase: ev.target.value })} maxLength={120} />
                    </Field>
                    <Field label={e.howTo} htmlFor={`cl-how-${i}`} className="md:col-span-3">
                      <Textarea id={`cl-how-${i}`} rows={2} value={it.howTo ?? ''} onChange={(ev) => patch(i, { howTo: ev.target.value })} maxLength={4000} />
                    </Field>
                  </fieldset>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
      </Stack>
    </Page>
  );
}
