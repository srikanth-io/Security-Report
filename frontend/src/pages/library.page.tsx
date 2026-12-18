import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus, Save, Search, Trash2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { codeToText, cn } from '../lib/utils';
import { OWASP_TOP_10_2025, REMEDIATION_PRIORITIES } from '../lib/types';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { ArrayEditor } from '../components/array-editor';
import { CvssInput } from '../components/cvss-input';
import { useToast } from '../providers/toast.provider';

type Remediation = { order: number; priority: 'immediate' | 'short-term' | 'long-term'; text: string };

type LibraryFinding = {
  id: string;
  title: string;
  shortTitle?: string | null;
  description: string[];
  impact: string[];
  remediation: Remediation[];
  owaspTop10?: string | null;
  owaspApi?: string | null;
  cweIds: string[];
  cvssVector?: string | null;
};

const EMPTY: Omit<LibraryFinding, 'id'> = {
  title: '',
  shortTitle: '',
  description: [''],
  impact: [''],
  remediation: [{ order: 1, priority: 'short-term', text: '' }],
  owaspTop10: '',
  owaspApi: '',
  cweIds: [],
  cvssVector: '',
};

/**
 * Library of reusable finding templates (CLAUDE.md §10 item 5).
 * Left column lists every template with search; right column is the
 * editor. Save wiring is one PATCH or POST; Delete is one call. Each
 * template is copied into a target engagement+round via POST
 * /engagements/:id/findings/from-library/:libraryId.
 */
export function LibraryPage() {
  const qc = useQueryClient();
  const { push } = useToast();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<LibraryFinding | null>(null);

  const list = useQuery({
    queryKey: ['library'],
    queryFn: () => api.get<LibraryFinding[]>('/library/findings'),
  });

  // Hydrate the local draft only when the user changes selection.
  // react-query's refetchOnWindowFocus can produce a fresh list.data
  // reference while the user is typing; depending on it here would
  // overwrite unsaved edits every time the window regained focus.
  // The ref lets us reach into the current list without re-firing.
  const listRef = useRef(list.data);
  listRef.current = list.data;
  useEffect(() => {
    if (selected === null) {
      setDraft(null);
      return;
    }
    if (selected === '__new__') {
      setDraft({ id: '__new__', ...EMPTY });
      return;
    }
    const rows = listRef.current;
    if (!rows) return; // first load: the next effect fires when list.data arrives
    const row = rows.find((r) => r.id === selected);
    if (row) {
      // The server returns undefined for empty arrays/strings; coerce to
      // the editor's expected shape so .join() and .length are safe.
      setDraft({
        ...row,
        description: row.description?.length ? row.description : [''],
        impact: row.impact?.length ? row.impact : [''],
        remediation: row.remediation?.length
          ? row.remediation
          : [{ order: 1, priority: 'short-term', text: '' }],
        cweIds: row.cweIds ?? [],
        shortTitle: row.shortTitle ?? '',
        owaspTop10: row.owaspTop10 ?? '',
        owaspApi: row.owaspApi ?? '',
        cvssVector: row.cvssVector ?? '',
      });
    }
  }, [selected]);

  // Separate effect for the first-load case: selection may have been
  // set before the list arrived (e.g. a deep-link in a future route),
  // so hydrate once when data lands AND nothing is already drafted.
  useEffect(() => {
    if (!list.data || !selected || selected === '__new__' || draft) return;
    const row = list.data.find((r) => r.id === selected);
    if (!row) return;
    setDraft({
      ...row,
      description: row.description?.length ? row.description : [''],
      impact: row.impact?.length ? row.impact : [''],
      remediation: row.remediation?.length
        ? row.remediation
        : [{ order: 1, priority: 'short-term', text: '' }],
      cweIds: row.cweIds ?? [],
      shortTitle: row.shortTitle ?? '',
      owaspTop10: row.owaspTop10 ?? '',
      owaspApi: row.owaspApi ?? '',
      cvssVector: row.cvssVector ?? '',
    });
  }, [list.data, selected, draft]);

  const filtered = useMemo(() => {
    const rows = list.data ?? [];
    const s = search.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter(
      (r) =>
        r.title.toLowerCase().includes(s) ||
        (r.shortTitle ?? '').toLowerCase().includes(s) ||
        (r.owaspTop10 ?? '').toLowerCase().includes(s),
    );
  }, [list.data, search]);

  const save = useMutation({
    mutationFn: async (input: Omit<LibraryFinding, 'id'> & { id?: string }) => {
      const body = {
        title: input.title,
        shortTitle: input.shortTitle || undefined,
        description: input.description.filter((p) => p.trim()),
        impact: input.impact.filter((p) => p.trim()),
        remediation: input.remediation
          .filter((r) => r.text.trim())
          .map((r, i) => ({ ...r, order: i + 1 })),
        owaspTop10: input.owaspTop10 || undefined,
        owaspApi: input.owaspApi || undefined,
        cweIds: input.cweIds,
        cvssVector: input.cvssVector || undefined,
      };
      if (input.id && input.id !== '__new__') {
        return api.patch<LibraryFinding>(`/library/findings/${input.id}`, body);
      }
      return api.post<LibraryFinding>('/library/findings', body);
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['library'] });
      setSelected(data.id);
      push({ title: 'Template saved' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Save failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/library/findings/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['library'] });
      setSelected(null);
      setDraft(null);
      push({ title: 'Template removed' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Remove failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  function field<K extends keyof LibraryFinding>(key: K, value: LibraryFinding[K]) {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  return (
    <div className="space-y-4 h-full flex flex-col">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-semibold flex items-center gap-2">
            <BookOpen className="h-6 w-6" /> Library
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Reusable finding templates. Instantiate from the Findings panel on any draft round.
          </p>
        </div>
        <Button onClick={() => setSelected('__new__')}>
          <Plus className="h-4 w-4 mr-2" /> New template
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 flex-1 min-h-0">
        <Card className="flex flex-col min-h-0">
          <CardHeader className="pb-3">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search templates"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0 flex-1 overflow-y-auto">
            {list.isLoading ? (
              <p className="text-sm text-muted-foreground p-4">Loading…</p>
            ) : filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground p-6 text-center">
                {search ? 'No matches.' : 'No templates yet. Create your first one.'}
              </p>
            ) : (
              <ul className="divide-y">
                {filtered.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(t.id)}
                      className={cn(
                        'w-full text-left px-4 py-3 hover:bg-muted/40',
                        selected === t.id && 'bg-primary/10',
                      )}
                    >
                      <div className="font-medium truncate">{t.title}</div>
                      <div className="text-xs text-muted-foreground truncate mt-0.5">
                        {t.owaspTop10 ?? 'No OWASP mapping'}
                        {t.cvssVector && ` · ${t.cvssVector}`}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {draft ? (
          <Card className="flex flex-col min-h-0">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-lg">
                {draft.id === '__new__' ? 'New template' : 'Edit template'}
              </CardTitle>
              <div className="flex items-center gap-2">
                {draft.id !== '__new__' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (confirm(`Remove "${draft.title}"?`)) remove.mutate(draft.id);
                    }}
                    disabled={remove.isPending}
                  >
                    <Trash2 className="h-4 w-4 mr-1 text-destructive" /> Delete
                  </Button>
                )}
                <Button onClick={() => save.mutate(draft)} disabled={save.isPending || !draft.title.trim()}>
                  <Save className="h-4 w-4 mr-2" /> {save.isPending ? 'Saving…' : 'Save'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>Title</Label>
                  <Input value={draft.title} onChange={(e) => field('title', e.target.value)} placeholder="Session token accepted after logout" />
                </div>
                <div className="space-y-1">
                  <Label>Short title (optional)</Label>
                  <Input
                    value={draft.shortTitle ?? ''}
                    onChange={(e) => field('shortTitle', e.target.value)}
                    placeholder="Stale session after logout"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <Label>OWASP Top 10:2025</Label>
                  <Select value={draft.owaspTop10 ?? ''} onChange={(e) => field('owaspTop10', e.target.value)}>
                    <option value="">— none —</option>
                    {OWASP_TOP_10_2025.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>OWASP API (optional)</Label>
                  <Input
                    value={draft.owaspApi ?? ''}
                    onChange={(e) => field('owaspApi', e.target.value)}
                    placeholder="API4:2023"
                  />
                </div>
                <div className="space-y-1">
                  <Label>CWE IDs (comma-sep)</Label>
                  <Input
                    value={draft.cweIds.join(', ')}
                    onChange={(e) =>
                      field(
                        'cweIds',
                        e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      )
                    }
                    placeholder="CWE-384, CWE-613"
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Default CVSS vector (optional)</Label>
                <CvssInput value={draft.cvssVector ?? ''} onChange={(v) => field('cvssVector', v)} />
              </div>

              <div className="space-y-2">
                <Label>Description paragraphs</Label>
                <ArrayEditor
                  value={draft.description}
                  onChange={(next) => field('description', next)}
                  placeholder="One paragraph of description."
                />
              </div>

              <div className="space-y-2">
                <Label>Business impact paragraphs</Label>
                <ArrayEditor
                  value={draft.impact}
                  onChange={(next) => field('impact', next)}
                  placeholder="Why this matters to the business."
                />
              </div>

              <div className="space-y-2">
                <Label>Remediation</Label>
                <div className="space-y-2">
                  {draft.remediation.map((r, i) => (
                    <div key={i} className="flex gap-2 items-start">
                      <span className="text-muted-foreground font-mono text-xs pt-2 w-6 text-right">
                        {i + 1}.
                      </span>
                      <Select
                        value={r.priority}
                        onChange={(e) => {
                          const next = [...draft.remediation];
                          next[i] = { ...r, priority: e.target.value as Remediation['priority'] };
                          field('remediation', next);
                        }}
                        className="w-32"
                      >
                        {REMEDIATION_PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </Select>
                      <Textarea
                        rows={2}
                        value={r.text}
                        onChange={(e) => {
                          const next = [...draft.remediation];
                          next[i] = { ...r, text: e.target.value };
                          field('remediation', next);
                        }}
                        placeholder="What to do, in imperative voice."
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          const next = draft.remediation.filter((_, j) => j !== i);
                          field('remediation', next);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      field('remediation', [
                        ...draft.remediation,
                        { order: draft.remediation.length + 1, priority: 'short-term', text: '' },
                      ])
                    }
                  >
                    <Plus className="h-3 w-3 mr-1" /> Add remediation
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="flex items-center justify-center p-12">
            <div className="text-center max-w-sm">
              <BookOpen className="h-10 w-10 mx-auto mb-3 text-muted-foreground/70" />
              <p className="text-sm text-muted-foreground">
                Pick a template on the left to edit, or create a new one above.
              </p>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
