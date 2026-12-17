import { ReactNode, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { useToast } from '../providers/toast.provider';

type Row = { id: string } & Record<string, unknown>;

export type FieldSpec<T extends Row> = {
  key: keyof T & string;
  label: string;
  /** How wide the cell is (Tailwind width class, e.g. "w-40"). */
  width?: string;
  /** Render function for a single row's cell when it is not in edit mode. */
  renderCell?: (row: T) => ReactNode;
  /** Render function for a single row's cell when it is in edit mode. */
  renderEditor: (
    value: unknown,
    onChange: (v: unknown) => void,
    row: T | null,
  ) => ReactNode;
  /** Default value for a new row. */
  initial?: unknown;
};

/**
 * Generic engagement-detail list editor. All six scope + coverage
 * sub-panels share this shape: fetch a list, add a row at the top, edit
 * a row in place, delete a row — one component covers them all. Each
 * concrete section wires up its own field specs and endpoint segment.
 */
export function InlineList<T extends Row>({
  title,
  description,
  endpoint,
  listQueryKey,
  fields,
  empty,
  rowSummary,
  disabled,
  extraColumns,
  defaultsOnCreate,
  listFilter,
}: {
  title: string;
  description?: string;
  /** Backend endpoint relative to /api, e.g. `engagements/<id>/assets`. */
  endpoint: string;
  /** react-query key used by the list fetch and invalidated on write. */
  listQueryKey: unknown[];
  fields: FieldSpec<T>[];
  empty: string;
  /** A short label for Delete-confirm toast and placeholder text. */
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
}) {
  const qc = useQueryClient();
  const { push } = useToast();

  const q = useQuery({
    queryKey: listQueryKey,
    queryFn: () => api.get<T[]>('/' + endpoint),
  });

  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<T>>({});
  const [adding, setAdding] = useState(false);
  const [addDraft, setAddDraft] = useState<Partial<T>>({});

  function reset() {
    setEditing(null);
    setDraft({});
    setAdding(false);
    setAddDraft({});
  }

  function toast(code: string, title: string) {
    push({ title, description: codeToText(code), variant: 'destructive' });
  }

  const create = useMutation({
    mutationFn: (input: Partial<T>) =>
      api.post<T>('/' + endpoint, { ...defaultsOnCreate, ...input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: listQueryKey });
      push({ title: `${title} added` });
      reset();
    },
    onError: (e) => toast(e instanceof ApiError ? e.code : 'HTTP_0', 'Add failed'),
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<T> }) =>
      api.patch<T>(`/${endpoint}/${id}`, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: listQueryKey });
      push({ title: `${title} saved` });
      reset();
    },
    onError: (e) => toast(e instanceof ApiError ? e.code : 'HTTP_0', 'Save failed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/${endpoint}/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: listQueryKey });
      push({ title: `${title} removed` });
    },
    onError: (e) => toast(e instanceof ApiError ? e.code : 'HTTP_0', 'Remove failed'),
  });

  function startAdd() {
    const initial: Partial<T> = {};
    for (const f of fields) {
      if (f.initial !== undefined) (initial as Record<string, unknown>)[f.key] = f.initial;
    }
    setAddDraft(initial);
    setAdding(true);
    setEditing(null);
  }

  function startEdit(row: T) {
    setEditing(row.id);
    setDraft({ ...row });
    setAdding(false);
  }

  const rows = (q.data ?? []).filter((r) => (listFilter ? listFilter(r) : true));

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            {description && (
              <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
            )}
          </div>
          {!disabled && !adding && (
            <Button variant="outline" size="sm" onClick={startAdd}>
              <Plus className="h-3 w-3 mr-1" /> Add
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y bg-muted/30">
              {fields.map((f) => (
                <th key={f.key} className={`text-left py-2 px-3 font-medium ${f.width ?? ''}`}>
                  {f.label}
                </th>
              ))}
              {extraColumns?.map((c) => (
                <th key={c.label} className={`text-left py-2 px-3 font-medium ${c.width ?? ''}`}>
                  {c.label}
                </th>
              ))}
              <th className="w-24 py-2 px-3 text-right" />
            </tr>
          </thead>
          <tbody>
            {adding && (
              <tr className="border-b bg-primary/5">
                {fields.map((f) => (
                  <td key={f.key} className="py-2 px-3 align-top">
                    {f.renderEditor(
                      (addDraft as Record<string, unknown>)[f.key],
                      (v) => setAddDraft((prev) => ({ ...prev, [f.key]: v } as Partial<T>)),
                      null,
                    )}
                  </td>
                ))}
                {extraColumns?.map((c) => (
                  <td key={c.label} className="py-2 px-3 align-top text-muted-foreground text-xs">
                    —
                  </td>
                ))}
                <td className="py-2 px-3 text-right align-top space-x-1 whitespace-nowrap">
                  <Button
                    size="sm"
                    onClick={() => create.mutate(stripEmpty(addDraft))}
                    disabled={create.isPending}
                  >
                    <Save className="h-3 w-3 mr-1" /> Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={reset}>
                    Cancel
                  </Button>
                </td>
              </tr>
            )}
            {rows.map((row) => {
              const isEditing = editing === row.id;
              return (
                <tr key={row.id} className="border-b hover:bg-muted/20">
                  {fields.map((f) => (
                    <td key={f.key} className="py-2 px-3 align-top">
                      {isEditing
                        ? f.renderEditor(
                            (draft as Record<string, unknown>)[f.key],
                            (v) => setDraft((prev) => ({ ...prev, [f.key]: v } as Partial<T>)),
                            row,
                          )
                        : f.renderCell
                        ? f.renderCell(row)
                        : renderDefault(row[f.key])}
                    </td>
                  ))}
                  {extraColumns?.map((c) => (
                    <td key={c.label} className="py-2 px-3 align-top">
                      {c.render(row)}
                    </td>
                  ))}
                  <td className="py-2 px-3 text-right align-top whitespace-nowrap">
                    {isEditing ? (
                      <>
                        <Button
                          size="sm"
                          onClick={() => update.mutate({ id: row.id, input: stripEmpty(draft) })}
                          disabled={update.isPending}
                        >
                          <Save className="h-3 w-3 mr-1" /> Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={reset}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      !disabled && (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => startEdit(row)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const label = rowSummary ? rowSummary(row) : title;
                              if (confirm(`Remove ${label}?`)) remove.mutate(row.id);
                            }}
                          >
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </>
                      )
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && !adding && (
              <tr>
                <td
                  colSpan={fields.length + (extraColumns?.length ?? 0) + 1}
                  className="py-6 px-3 text-sm text-muted-foreground text-center"
                >
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function renderDefault(v: unknown): ReactNode {
  if (v === null || v === undefined || v === '') {
    return <span className="text-muted-foreground text-xs">—</span>;
  }
  return String(v);
}

function stripEmpty<T>(draft: Partial<T>): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(draft as Record<string, unknown>)) {
    if (v === '' || v === undefined) continue;
    out[k] = v;
  }
  return out as Partial<T>;
}
