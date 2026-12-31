import { useKeptDraft } from '../lib/kept-draft';
import { Check, X } from '../components/icons';
import type * as React from 'react';
import { ReactNode, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from './icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import { Button } from './ui/button';
import { SectionCard } from './ui/card';
import { HeaderActions } from './header-actions';
import { ConfirmDialog } from './ui/alert-dialog';
import { TableSkeleton } from './ui/misc';
import { EmptyState, ErrorState } from './page';
import { TablePager, usePaged } from './ui/table-pager';
import { RowMenu } from './engagement/row-menu';
import { useToast } from '../providers/toast.provider';
import { Sheet, SheetContent, SheetActions } from './ui/sheet';
import { Label } from './ui/label';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './ui/table';

type Row = { id: string } & Record<string, unknown>;

export type FieldSpec<T extends Row> = {
  key: keyof T & string;
  label: string;
  /** Must be filled before save; checked here so the API is never sent an empty value. */
  required?: boolean;
  /** How wide the cell is (Tailwind width class, e.g. "w-40"). */
  width?: string;
  /** Least width in px while editing, for a list whose choices are longer than its column. */
  editWidth?: number;
  /** Render function for a single row's cell when it is not in edit mode. */
  renderCell?: (row: T) => ReactNode;
  /** Render function for a single row's cell when it is in edit mode. */
  renderEditor: (
    value: unknown,
    onChange: (v: unknown) => void,
    row: T | null,
  ) => ReactNode;
  /** Sent when the field was emptied on an edit; without it an emptied field keeps its stored value. */
  emptyAs?: '' | null;
  /** The stored value is a date-time: edit and send its YYYY-MM-DD part. */
  date?: boolean;
  /** Only in the edit form, not a table column. */
  hideColumn?: boolean;
  /** Default value for a new row. */
  initial?: unknown;
};


/**
 * Generic list editor: fetch a list, add a row at the top, edit a row in
 * place, delete a row. Each concrete section wires up its own field specs
 * and endpoint segment. A list with a single field renders without the
 * header row, as a plain list of entries.
 */
export function InlineList<T extends Row>({
  title,
  description,
  routes,
  listQueryKey,
  fields,
  empty,
  rowSummary,
  disabled,
  extraColumns,
  defaultsOnCreate,
  listFilter,
  editMode = 'inline',
  toolbar,
  headerButtons,
}: {
  title: string;
  description?: string;
  /** Search / filters shown at the right end of the card header, before Add. */
  toolbar?: ReactNode;
  /** Set on an engagement tab's only list: these buttons and Add move to the title section above the tabs. */
  headerButtons?: ReactNode;
  /** Backend route names relative to /api, e.g. `engagements/<id>/listAssets`. */
  routes: { list: string; create: string; update: string; remove: string };
  /** react-query key used by the list fetch and invalidated on write. */
  listQueryKey: unknown[];
  fields: FieldSpec<T>[];
  empty: string;
  /** A short label for the delete confirmation. */
  rowSummary?: (row: T) => string;
  disabled?: boolean;
  /** Optional trailing columns for computed cells (per-row badges). */
  extraColumns?: Array<{ label: string; width?: string; render: (row: T) => ReactNode }>;
  /**
   * Extra fields to fold into every create payload — covers the case
   * where a parent splits one endpoint into two UI sections (scope
   * notes by kind), so the per-section fixed value stays out of the
   * visible fields.
   */
  defaultsOnCreate?: Partial<T>;
  /**
   * Optional client-side filter applied to the fetched list before
   * rendering. Same use case as defaultsOnCreate.
   */
  listFilter?: (row: T) => boolean;
  /** 'inline' edits inside the row; 'sheet' opens a side panel for add and edit. */
  editMode?: 'inline' | 'sheet';
}) {
  const t = ui.engagement.inlineList;
  const qc = useQueryClient();
  const toast = useToast();

  const q = useQuery({
    queryKey: listQueryKey,
    queryFn: () => api.get<T[]>('/' + routes.list),
  });

  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<T>>({});
  const [adding, setAdding] = useState(false);
  const [addDraft, setAddDraft] = useState<Partial<T>>({});
  const [pendingDelete, setPendingDelete] = useState<T | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // The row being added or edited opens again after a refresh.
  useKeptDraft<{ editing: string | null; adding: boolean; draft: Partial<T>; addDraft: Partial<T> }>({
    key: `list:${listQueryKey.join(':')}:${title}`,
    ready: q.isSuccess && !disabled,
    value: { editing, adding, draft, addDraft },
    restore: (v) => {
      if (v.editing && !q.data?.some((r) => r.id === v.editing)) return reset(); // deleted meanwhile
      setEditing(v.editing);
      setAdding(v.adding);
      setDraft(v.draft);
      setAddDraft(v.addDraft);
      setSheetOpen(editMode === 'sheet' && (v.adding || !!v.editing));
    },
  });

  // Required fields left empty on the last save attempt.
  const [missing, setMissing] = useState<string[]>([]);
  function guard(values: Partial<T>, save: () => void) {
    const m = fields
      .filter((f) => f.required)
      .filter((f) => {
        const v = (values as Record<string, unknown>)[f.key];
        return v === undefined || v === null || (typeof v === 'string' && !v.trim());
      })
      .map((f) => f.key as string);
    setMissing(m);
    if (m.length === 0) save();
  }
  const fieldError = (f: FieldSpec<T>) =>
    missing.includes(f.key) ? (
      <div role="alert" className="mt-1 text-xs text-sev-critical">
        {t.required(f.label)}
      </div>
    ) : null;

  function reset() {
    setMissing([]);
    setSheetOpen(false);
    setEditing(null);
    setDraft({});
    setAdding(false);
    setAddDraft({});
  }

  const fail = (e: unknown, heading: string) =>
    toast.error(heading, codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError));

  const create = useMutation({
    mutationFn: (input: Partial<T>) =>
      api.post<T>('/' + routes.create, { ...defaultsOnCreate, ...input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: listQueryKey });
      toast.success(t.added(title));
      reset();
    },
    onError: (e) => fail(e, t.addFailed),
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<T> }) =>
      api.patch<T>(`/${routes.update}/${id}`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: listQueryKey });
      toast.success(t.saved(title));
      reset();
    },
    onError: (e) => fail(e, t.saveFailed),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/${routes.remove}/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: listQueryKey });
      toast.success(t.removed(title));
      setPendingDelete(null);
    },
    onError: (e) => {
      fail(e, t.removeFailed);
      setPendingDelete(null);
    },
  });

  function startAdd() {
    const initial: Partial<T> = {};
    for (const f of fields) {
      if (f.initial !== undefined) (initial as Record<string, unknown>)[f.key] = f.initial;
    }
    if (editMode === 'sheet') {
      setDraft(initial);
      setAdding(true);
      setEditing(null);
      setSheetOpen(true);
      return;
    }
    setAddDraft(initial);
    setAdding(true);
    setEditing(null);
  }

  function startEdit(row: T) {
    setEditing(row.id);
    const next: Record<string, unknown> = { ...row };
    for (const f of fields) {
      if (f.date && typeof next[f.key] === 'string') next[f.key] = (next[f.key] as string).slice(0, 10);
    }
    setDraft(next as Partial<T>);
    setAdding(false);
    if (editMode === 'sheet') setSheetOpen(true);
  }

  const rows = (q.data ?? []).filter((r) => (listFilter ? listFilter(r) : true));
  const { pageRows, pager } = usePaged(rows);

  const columns = fields.filter((f) => !f.hideColumn);
  /** An edit sends the filled fields, and says which ones were emptied. */
  const editPayload = () => {
    const out: Record<string, unknown> = stripEmpty(draft);
    for (const f of fields) {
      if (f.emptyAs !== undefined && !(f.key in out)) out[f.key] = f.emptyAs;
    }
    return out as Partial<T>;
  };

  const plainList = fields.length === 1 && !extraColumns?.length;
  const showTable = (adding && editMode === 'inline') || rows.length > 0;

  const cell = (key: string, first: boolean, children: ReactNode, className?: string) =>
    first ? (
      <TableHead key={key} scope="row" className={className}>
        {children}
      </TableHead>
    ) : (
      <TableCell key={key} className={className}>
        {children}
      </TableCell>
    );

  /**
   * A row being added or edited is one cell across the table: each field has
   * its name above it and room for its text, whatever the columns' widths, and
   * the fields wrap. A field without a column width gets the most room.
   */
  const editRow = (
    key: string,
    row: T | null,
    values: Partial<T>,
    setValues: React.Dispatch<React.SetStateAction<Partial<T>>>,
    onSave: () => void,
    saving: boolean,
  ) => (
    <TableRow key={key}>
      <TableCell colSpan={columns.length + (extraColumns?.length ?? 0) + 1} data-edit-row="">
        <div className="flex items-start gap-3 max-sm:flex-col-reverse max-sm:items-stretch">
          <div className="flex min-w-0 flex-1 flex-wrap gap-3">
            {columns.map((f) => (
              <div
                key={f.key}
                role="group"
                aria-label={f.label}
                aria-invalid={missing.includes(f.key) || undefined}
                className="min-w-0"
                style={{ flex: `${f.width ? 1 : 3} 1 min(100%, ${editBasis(f, row)}px)` }}
              >
                {!plainList && (
                  <div aria-hidden="true" className="mb-1.5 text-xs font-semibold text-muted-foreground">
                    {f.label}
                  </div>
                )}
                {f.renderEditor(
                  (values as Record<string, unknown>)[f.key],
                  (v) => setValues((prev) => ({ ...prev, [f.key]: v } as Partial<T>)),
                  row,
                )}
                {fieldError(f)}
              </div>
            ))}
          </div>
          {editActions(onSave, saving)}
        </div>
      </TableCell>
    </TableRow>
  );

  const editActions = (onSave: () => void, saving: boolean) => (
    <div className={cn('flex flex-none items-center justify-end gap-2', !plainList && 'sm:pt-[22px]')}>
      <Button size="icon-sm" aria-label={t.save} onClick={onSave} loading={saving}>
        <Check aria-hidden="true" />
      </Button>
      <Button aria-label={t.cancel} size="icon-sm" variant="ghost" onClick={reset} disabled={saving}>
        <X aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <SectionCard
      title={title}
      description={description}
      action={
        (toolbar || (!headerButtons && !disabled && !adding)) && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* `contents`: the toolbar's controls and Add wrap as one row, so Add never sits alone. */}
            {toolbar && <div className="contents [&>div]:contents">{toolbar}</div>}
            {!headerButtons && !disabled && !adding && (
              <Button aria-label={t.add} variant="outline" size="icon-sm" onClick={startAdd}>
                <Plus aria-hidden="true" />
              </Button>
            )}
          </div>
        )
      }
    >
      {headerButtons && (
        <HeaderActions>
          {headerButtons}
          {!disabled && !adding && (
            <Button aria-label={t.add} variant="outline" size="icon" onClick={startAdd}>
              <Plus aria-hidden="true" />
            </Button>
          )}
        </HeaderActions>
      )}
      {q.isLoading && <TableSkeleton label={t.loading} />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.data && !showTable && <EmptyState title={empty} />}
      {q.data && showTable && (
        <div className="flex flex-col gap-4">
          <Table style={{ minWidth: plainList ? 0 : 640 }}>
            <TableHeader className={cn(plainList && 'sr-only')}>
              <TableRow>
                {columns.map((f) => (
                  <TableHead key={f.key} scope="col" className={f.width}>
                    {f.label}
                  </TableHead>
                ))}
                {extraColumns?.map((c) => (
                  <TableHead key={c.label} scope="col" className={c.width}>
                    {c.label}
                  </TableHead>
                ))}
                <TableHead scope="col" className="row-actions-head w-12">
                  <span className="sr-only">{t.actions}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {adding &&
                editMode === 'inline' &&
                editRow('new', null, addDraft, setAddDraft, () => guard(addDraft, () => create.mutate(stripEmpty(addDraft))), create.isPending)}
              {pageRows.map((row) => {
                if (editMode === 'inline' && editing === row.id) {
                  return editRow(row.id, row, draft, setDraft, () => guard(draft, () => update.mutate({ id: row.id, input: editPayload() })), update.isPending);
                }
                return (
                  <TableRow key={row.id}>
                    {columns.map((f, i) => cell(f.key, i === 0, f.renderCell ? f.renderCell(row) : renderDefault(row[f.key])))}
                    {extraColumns?.map((c) => <TableCell key={c.label}>{c.render(row)}</TableCell>)}
                    <TableCell className="row-actions whitespace-nowrap text-right">
                      {!disabled && (
                        <RowMenu
                          label={ui.common.actions.rowActions}
                          items={[
                            {
                              label: t.edit,
                              icon: <Pencil aria-hidden="true" />,
                              onSelect: () => startEdit(row),
                            },
                            {
                              label: t.delete,
                              icon: <Trash2 aria-hidden="true" />,
                              destructive: true,
                              onSelect: () => setPendingDelete(row),
                            },
                          ]}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePager {...pager} className="mt-3" />
        </div>
      )}

      {editMode === 'sheet' && (
        <Sheet open={sheetOpen} onOpenChange={(o) => { if (!o && !create.isPending && !update.isPending) reset(); }}>
          <SheetContent title={adding ? t.add : t.edit} description={title}>
            <div className="flex flex-col gap-4">
              {fields.map((f) => (
                <div key={f.key} className="flex flex-col gap-1.5">
                  <Label>{f.label}</Label>
                  {f.renderEditor(
                    (draft as Record<string, unknown>)[f.key],
                    (v) => setDraft((prev) => ({ ...prev, [f.key]: v } as Partial<T>)),
                    editing ? rows.find((r) => r.id === editing) ?? null : null,
                  )}
                  {fieldError(f)}
                </div>
              ))}
            </div>
            <SheetActions>
              <Button
                size="icon"
                aria-label={t.save}
                loading={create.isPending || update.isPending}
                onClick={() =>
                  guard(draft, () =>
                    adding
                      ? create.mutate(stripEmpty(draft))
                      : editing && update.mutate({ id: editing, input: editPayload() }),
                  )
                }
              >
                <Check aria-hidden="true" />
              </Button>
            </SheetActions>
          </SheetContent>
        </Sheet>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={t.confirmTitle(
          (pendingDelete && rowSummary ? rowSummary(pendingDelete) : '') || t.confirmFallback,
        )}
        description={t.confirmBody}
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        loading={remove.isPending}
        onConfirm={() => pendingDelete && remove.mutate(pendingDelete.id)}
      />
    </SectionCard>
  );
}

/** Room for the text a field already holds, so opening a row for editing never cuts it off. */
function editBasis<T extends Row>(f: FieldSpec<T>, row: T | null): number {
  if (f.editWidth) return f.editWidth;
  const stored = row?.[f.key];
  const text = typeof stored === 'string' ? stored.length * 8 + 34 : 0;
  return Math.max(f.width ? 200 : 320, text);
}

// Empty values render nothing: no dash, no placeholder.
function renderDefault(v: unknown): ReactNode {
  if (v === null || v === undefined || v === '') return null;
  return String(v);
}

function stripEmpty<T>(draft: Partial<T>): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(draft as Record<string, unknown>)) {
    if (v === '' || v === undefined || v === null) continue;
    out[k] = v;
  }
  return out as Partial<T>;
}
