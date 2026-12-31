// Library (screens 05 and 05a). The grid lists reusable finding templates;
// `?template=<id>` (or `?template=new`) opens the template editor as a
// sub-page of the library. A template is copied into an engagement's draft
// round through POST /engagements/:id/createFindingFromLibrary/:libraryId.
import { useKeptDraft } from '../lib/kept-draft';
import { useId, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Plus, Trash2, Check, Pencil, Send, X } from '../components/icons';
import { scoreVector, severityFromScore } from '@security-report/shared';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { SEVERITY_ORDER } from '../lib/status';
import { OWASP_TOP_10_2025, owaspTop10Label, REMEDIATION_PRIORITIES } from '../lib/types';
import type { EngagementListItem } from '../lib/types';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { SearchInput } from '../components/ui/search-input';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import { Alert } from '../components/ui/alert';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { SectionCard } from '../components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/table';
import { PagedRows } from '../components/ui/table-pager';
import { EmptyState, ErrorState, Field, Mono, Muted, Page, PageHeader, Stack, type Crumb } from '../components/page';
import { PageLoader } from '../components/math-loader';
import { SeverityBadge } from '../components/severity-badge';
import { CardSlotCtx } from '../components/ui/action-slot';
import { ArrayEditor } from '../components/array-editor';
import { CvssInput } from '../components/cvss-input';
import { optionLabel } from '../components/home/format';
import { useToast } from '../providers/toast.provider';

const t = ui.home.library;

type Priority = 'immediate' | 'short-term' | 'long-term';
type Remediation = { order?: number; priority: Priority; text: string };

type LibraryFinding = {
  id: string;
  title: string;
  description: string[];
  impact: string[];
  remediation: Remediation[];
  owaspTop10?: string | null;
  owaspApi?: string | null;
  cweIds?: string[] | null;
  defaultVector?: string | null;
};

const NEW = 'new';
const editorHref = (id: string) => `/library?template=${encodeURIComponent(id)}`;

/** Severity is always derived from the vector; null when there is no valid vector. */
function severityOf(vector: string | null | undefined): string | null {
  if (!vector) return null;
  try {
    return severityFromScore(scoreVector(vector));
  } catch {
    return null;
  }
}

/** CVSS score of the default vector; null when there is no valid vector. */
function scoreOf(vector: string | null | undefined): number | null {
  if (!vector) return null;
  try {
    return scoreVector(vector);
  } catch {
    return null;
  }
}

/** "A02" from "A02:2025 Security Misconfiguration". */
const owaspCode = (value: string | null | undefined) => (value ? owaspTop10Label(value).split(':')[0]!.trim() : null);

export function LibraryPage() {
  const [params] = useSearchParams();
  const template = params.get('template');

  const list = useQuery({
    queryKey: ['library'],
    queryFn: () => api.get<LibraryFinding[]>('/library/listLibraryFindings'),
  });

  if (template) {
    return (
      <TemplateEditor
        key={template}
        id={template}
        rows={list.data}
        loading={list.isLoading}
        failed={list.isError}
        onRetry={() => list.refetch()}
      />
    );
  }
  return <LibraryGrid rows={list.data ?? []} loading={list.isLoading} failed={list.isError} onRetry={() => list.refetch()} />;
}

// ─── List (05) ───────────────────────────────────────────────────────────────

function LibraryGrid({
  rows,
  loading,
  failed,
  onRetry,
}: {
  rows: LibraryFinding[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const [search, setSearch] = useState('');
  const [owasp, setOwasp] = useState('');
  const [severity, setSeverity] = useState('');
  const [using, setUsing] = useState<LibraryFinding | null>(null);
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!s ||
          r.title.toLowerCase().includes(s) ||
          owaspTop10Label(r.owaspTop10 ?? '').toLowerCase().includes(s) ||
          (r.cweIds ?? []).some((c) => c.toLowerCase().includes(s))) &&
        (!owasp || owaspCode(r.owaspTop10) === owasp) &&
        (!severity || severityOf(r.defaultVector) === severity),
    );
  }, [rows, search, owasp, severity]);

  const newTemplate = (
    <Button size="icon" aria-label={t.newTemplate} asChild>
      <Link to={editorHref(NEW)} className="no-underline">
        <Plus aria-hidden="true" />
      </Link>
    </Button>
  );

  const filtering = !!(search.trim() || owasp || severity);
  const clear = () => {
    setSearch('');
    setOwasp('');
    setSeverity('');
  };

  return (
    <Page crumbs={[ui.common.crumbs.home, ui.common.crumbs.library]}>
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} actions={newTemplate} />

        {loading ? (
          <SectionCard title={t.listTitle}>
            <TableSkeleton label={t.loading} />
          </SectionCard>
        ) : failed ? (
          <ErrorState onRetry={onRetry} />
        ) : rows.length === 0 ? (
          <EmptyState
            size="lg"
            icon={<BookOpen aria-hidden="true" />}
            title={t.empty.title}
            body={t.empty.body}
          />
        ) : (
          // One card: title, count, filters at the header's right end, then the paged table.
          <SectionCard
            title={t.listTitle}
            description={t.listDescription(filtered.length, rows.length)}
            action={
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <div className="w-full sm:w-[280px]">
                  <SearchInput aria-label={t.searchLabel} placeholder={t.searchPlaceholder} value={search} onSearch={setSearch} />
                </div>
                <div className="w-full sm:w-[220px]">
                  <Select aria-label={t.owaspFilter} value={owasp} onChange={(e) => setOwasp(e.target.value)}>
                    <option value="">{t.allOwasp}</option>
                    {OWASP_TOP_10_2025.map((c) => (
                      <option key={c} value={owaspCode(c)!}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="w-full sm:w-[170px]">
                  <Select aria-label={t.severityFilter} value={severity} onChange={(e) => setSeverity(e.target.value)}>
                    <option value="">{t.allSeverities}</option>
                    {SEVERITY_ORDER.map((sv) => (
                      <option key={sv} value={sv}>
                        {ui.common.severityFull[sv]}
                      </option>
                    ))}
                  </Select>
                </div>
                {filtering && (
                  <Button size="icon" aria-label={t.noMatch.clear} variant="ghost" onClick={clear}>
                    <X aria-hidden="true" />
                  </Button>
                )}
              </div>
            }
          >
            {filtered.length === 0 ? (
              <EmptyState title={t.noMatch.title} body={t.noMatch.body} />
            ) : (
              <PagedRows rows={filtered} resetKey={[search, owasp, severity]}>
                {(pageRows) => (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col" className="w-[46%]">{t.columns.template}</TableHead>
                        <TableHead scope="col" className="w-[18%]">{t.columns.severity}</TableHead>
                        <TableHead scope="col" className="w-[18%]">{t.columns.owasp}</TableHead>
                        <TableHead scope="col" className="w-[18%]">{t.columns.cwe}</TableHead>
                        <TableHead scope="col" className="row-actions-head">
                          <span className="sr-only">{t.columns.actions}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pageRows.map((row) => (
                        <LibraryRow
                          key={row.id}
                          row={row}
                          onOpen={() => navigate(editorHref(row.id))}
                          onUse={() => setUsing(row)}
                        />
                      ))}
                    </TableBody>
                  </Table>
                )}
              </PagedRows>
            )}
          </SectionCard>
        )}
      </Stack>

      <UseInEngagementDialog template={using} onClose={() => setUsing(null)} />
    </Page>
  );
}

/**
 * One template: title with the start of its description, severity and score
 * from the default vector, OWASP and CWE. The row opens the editor; Use in
 * engagement and Edit float at the row's right end on hover.
 */
function LibraryRow({ row, onOpen, onUse }: { row: LibraryFinding; onOpen: () => void; onUse: () => void }) {
  const severity = severityOf(row.defaultVector);
  const score = scoreOf(row.defaultVector);
  const code = owaspCode(row.owaspTop10);
  const api = owaspCode(row.owaspApi);
  const summary = (row.description ?? []).find((p) => p.trim());
  return (
    <TableRow
      className="cursor-pointer"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button,input,select,textarea')) return;
        onOpen();
      }}
    >
      <TableHead scope="row" className="font-normal">
        <Link to={editorHref(row.id)} className="font-medium text-foreground no-underline hover:underline">
          {row.title}
        </Link>
        {summary && <p className="m-0 mt-0.5 line-clamp-1 text-xs text-muted-foreground">{summary}</p>}
      </TableHead>
      <TableCell>
        {severity ? (
          <div className="flex items-center gap-2">
            <SeverityBadge severity={severity} />
            {score !== null && <Mono>{score.toFixed(1)}</Mono>}
          </div>
        ) : (
          <Muted>{t.noVector}</Muted>
        )}
      </TableCell>
      <TableCell>
        {code || api ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {code && <Badge dot={false}>{code}</Badge>}
            {api && <Badge dot={false}>{api}</Badge>}
          </div>
        ) : (
          <Muted>—</Muted>
        )}
      </TableCell>
      <TableCell>
        <Muted>{(row.cweIds ?? []).join(', ') || '—'}</Muted>
      </TableCell>
      <TableCell className="row-actions text-right">
        <div className="flex items-center justify-end gap-1">
          <Button aria-label={t.use} variant="ghost" size="icon-sm" onClick={onUse}>
            <Send aria-hidden="true" />
          </Button>
          <Button asChild variant="ghost" size="icon-sm" aria-label={ui.common.actions.edit}>
            <Link to={editorHref(row.id)} className="no-underline">
              <Pencil aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function UseInEngagementDialog({ template, onClose }: { template: LibraryFinding | null; onClose: () => void }) {
  const d = t.useDialog;
  const qc = useQueryClient();
  const toast = useToast();
  const [engagementId, setEngagementId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const engagements = useQuery({
    queryKey: ['engagements'],
    queryFn: () => api.get<EngagementListItem[]>('/engagements/listEngagements'),
    enabled: !!template,
  });

  function close() {
    setError(null);
    onClose();
  }

  const add = useMutation({
    mutationFn: () =>
      api.post<{ code?: string }>(`/engagements/${engagementId}/createFindingFromLibrary/${template!.id}`),
    onSuccess: (finding) => {
      const engagement = engagements.data?.find((e) => e.id === engagementId);
      qc.invalidateQueries({ queryKey: ['findings', engagementId] });
      qc.invalidateQueries({ queryKey: ['snapshots'] });
      qc.invalidateQueries({ queryKey: ['engagements'] });
      toast.success(
        finding.code ? d.added(finding.code) : d.addedPlain,
        engagement ? d.addedBody(engagement.title) : undefined,
      );
      close();
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : null;
      setError(code === 'ROUND_NOT_FOUND' ? d.noDraft : codeToText(code, d.failedBody));
    },
  });

  return (
    <Dialog open={!!template} onOpenChange={(o) => !o && !add.isPending && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{d.title}</DialogTitle>
          {template && <DialogDescription>{d.description(template.title)}</DialogDescription>}
        </DialogHeader>
        {engagements.isError ? (
          <ErrorState onRetry={() => engagements.refetch()} />
        ) : (
          <Field
            label={d.engagement}
            htmlFor="library-use-engagement"
            hint={engagements.data?.length === 0 ? d.none : undefined}
          >
            {engagements.isLoading ? (
              <Skeleton className="h-10 rounded-lg" />
            ) : (
              <Select
                id="library-use-engagement"
                value={engagementId}
                onChange={(e) => {
                  setEngagementId(e.target.value);
                  setError(null);
                }}
              >
                <option value="">{d.placeholder}</option>
                {engagements.data?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {d.option(e.title, e.client.name)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {error && <Alert variant="error" title={d.failed}>{error}</Alert>}
        <DialogFooter>
          <Button size="icon" aria-label={d.confirm} disabled={!engagementId} loading={add.isPending} onClick={() => add.mutate()}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Editor (05a) ────────────────────────────────────────────────────────────

function TemplateEditor({
  id,
  rows,
  loading,
  failed,
  onRetry,
}: {
  id: string;
  rows: LibraryFinding[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const e = t.editor;
  const isNew = id === NEW;
  const row = isNew ? null : rows?.find((r) => r.id === id) ?? null;
  const back = { to: '/library', label: ui.common.back.library };
  const crumbs = [ui.common.crumbs.home, ui.common.crumbs.library, isNew ? e.newCrumb : row?.title ?? e.editTitle];

  if (isNew) return <TemplateForm initial={null} back={back} crumbs={crumbs} />;
  if (loading) {
    return (
      <Page back={back} crumbs={crumbs}>
        <PageLoader label={e.loading} />
      </Page>
    );
  }
  if (failed) {
    return (
      <Page back={back} crumbs={crumbs}>
        <ErrorState onRetry={onRetry} />
      </Page>
    );
  }
  if (!row) {
    return (
      <Page back={back} crumbs={crumbs}>
        <EmptyState size="lg" icon={<BookOpen aria-hidden="true" />} title={e.notFoundTitle} body={e.notFoundBody} />
      </Page>
    );
  }
  // The form copies the row once, on mount, so a background refetch of the
  // list never overwrites what is being typed.
  return <TemplateForm initial={row} back={back} crumbs={crumbs} />;
}

function TemplateForm({
  initial,
  back,
  crumbs,
}: {
  initial: LibraryFinding | null;
  back: { to: string; label: string };
  crumbs: Crumb[];
}) {
  const e = t.editor;
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState<string[]>(initial?.description?.length ? initial.description : ['']);
  const [impact, setImpact] = useState<string[]>(initial?.impact?.length ? initial.impact : ['']);
  const [remediation, setRemediation] = useState<Remediation[]>(
    initial?.remediation?.length ? initial.remediation : [{ priority: 'short-term', text: '' }],
  );
  const [owaspTop10, setOwaspTop10] = useState(owaspTop10Label(initial?.owaspTop10 ?? ''));
  const [owaspApi, setOwaspApi] = useState(initial?.owaspApi ?? '');
  const [cwe, setCwe] = useState((initial?.cweIds ?? []).join(', '));
  const [vector, setVector] = useState(initial?.defaultVector ?? '');
  const values = { title, description, impact, remediation, owaspTop10, owaspApi, cwe, vector };
  const kept = useKeptDraft({
    key: `library:${initial?.id ?? 'new'}`,
    value: values,
    restore: (v) => {
      setTitle(v.title);
      setDescription(v.description);
      setImpact(v.impact);
      setRemediation(v.remediation);
      setOwaspTop10(v.owaspTop10);
      setOwaspApi(v.owaspApi);
      setCwe(v.cwe);
      setVector(v.vector);
    },
  });
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const clean = {
    description: description.map((p) => p.trim()).filter(Boolean),
    impact: impact.map((p) => p.trim()).filter(Boolean),
    remediation: remediation.filter((r) => r.text.trim()),
  };
  const errors = {
    title: title.trim().length >= 2 ? null : e.titleRequired,
    description: clean.description.length > 0 ? null : e.descriptionRequired,
    impact: clean.impact.length > 0 ? null : e.impactRequired,
    remediation: clean.remediation.length > 0 ? null : e.remediationRequired,
  };
  const valid = Object.values(errors).every((x) => !x);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        title: title.trim(),
        description: clean.description,
        impact: clean.impact,
        remediation: clean.remediation.map((r) => ({ priority: r.priority, text: r.text.trim() })),
        owaspTop10: owaspTop10 || undefined,
        owaspApi: owaspApi.trim() || undefined,
        cweIds: cwe
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        defaultVector: vector.trim() || undefined,
      };
      return initial
        ? api.patch<LibraryFinding>(`/library/updateLibraryFinding/${initial.id}`, body)
        : api.post<LibraryFinding>('/library/createLibraryFinding', body);
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['library'] });
      kept.saved(values);
      toast.success(e.saved, data.title);
      navigate('/library');
    },
    onError: (err) => {
      toast.error(e.saveFailed, codeToText(err instanceof ApiError ? err.code : null, e.saveFailedBody));
    },
  });

  const remove = useMutation({
    mutationFn: () => api.del(`/library/deleteLibraryFinding/${initial!.id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['library'] });
      kept.saved(values);
      toast.success(e.removed, initial?.title);
      navigate('/library');
    },
    onError: (err) => {
      setConfirmDelete(false);
      toast.error(e.removeFailed, codeToText(err instanceof ApiError ? err.code : null, e.removeFailedBody));
    },
  });

  function setItem(i: number, patch: Partial<Remediation>) {
    setRemediation((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  const owaspOptions =
    owaspTop10 && !OWASP_TOP_10_2025.includes(owaspTop10) ? [owaspTop10, ...OWASP_TOP_10_2025] : OWASP_TOP_10_2025;

  return (
    <Page back={back} crumbs={crumbs}>
      <Stack>
        <PageHeader
          title={initial ? e.editTitle : e.newTitle}
          subtitle={initial ? e.subtitle : undefined}
          actions={
            <>
              {initial && (
                <Button size="icon" aria-label={ui.common.actions.delete} variant="destructive" onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
              <Button
                size="icon"
                aria-label={e.save}
                loading={save.isPending}
                onClick={() => {
                  setSubmitted(true);
                  if (valid) save.mutate();
                }}
              >
                <Check aria-hidden="true" />
              </Button>
            </>
          }
        />

        <div className="flex flex-wrap items-start gap-[var(--section-gap)]">
          <Card className="min-w-0 flex-[2_1_520px] p-card">
            <div className="flex min-w-0 flex-col gap-4">
              <Field label={e.title} htmlFor="tpl-title" error={submitted && errors.title}>
                <Input
                  id="tpl-title"
                  value={title}
                  onChange={(ev) => setTitle(ev.target.value)}
                  placeholder={e.titlePlaceholder}
                  aria-invalid={submitted && !!errors.title}
                />
              </Field>

              <Group label={e.description} error={submitted && errors.description}>
                <ArrayEditor value={description} onChange={setDescription} placeholder={e.descriptionPlaceholder} />
              </Group>

              <Group label={e.impact} error={submitted && errors.impact}>
                <ArrayEditor value={impact} onChange={setImpact} placeholder={e.impactPlaceholder} />
              </Group>

              <Group
                label={e.remediation}
                error={submitted && errors.remediation}
                action={
                  <Button
                    aria-label={e.addRemediation}
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setRemediation((list) => [...list, { priority: 'short-term', text: '' }])}
                  >
                    <Plus aria-hidden="true" />
                  </Button>
                }
              >
                <div className="flex flex-col gap-2">
                  {remediation.map((r, i) => (
                    <div key={i} className="flex flex-wrap items-start gap-2">
                      <span aria-hidden="true" className="w-5 pt-2.5 text-right font-mono text-xs text-muted-foreground">
                        {i + 1}
                      </span>
                      <Select
                        aria-label={e.remediationPriority(i + 1)}
                        className="w-[140px]"
                        value={r.priority}
                        onChange={(ev) => setItem(i, { priority: ev.target.value as Priority })}
                      >
                        {(REMEDIATION_PRIORITIES.includes(r.priority)
                          ? REMEDIATION_PRIORITIES
                          : [r.priority, ...REMEDIATION_PRIORITIES]
                        ).map((p) => (
                          <option key={p} value={p}>
                            {optionLabel('priority', p)}
                          </option>
                        ))}
                      </Select>
                      <Textarea
                        aria-label={e.remediationText(i + 1)}
                        className="min-w-[200px] flex-1"
                        rows={2}
                        value={r.text}
                        onChange={(ev) => setItem(i, { text: ev.target.value })}
                        placeholder={e.remediationPlaceholder}
                      />
                      {remediation.length > 1 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={e.removeRemediation(i + 1)}
                          label={ui.common.actions.remove}
                          onClick={() => setRemediation((list) => list.filter((_, j) => j !== i))}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </Group>
            </div>
          </Card>

          <Card className="min-w-0 flex-[1_1_390px] p-card">
            <div className="flex flex-col gap-3">
              <Field label={e.owaspTop10} htmlFor="tpl-owasp">
                <Select id="tpl-owasp" value={owaspTop10} onChange={(ev) => setOwaspTop10(ev.target.value)}>
                  <option value="">{e.owaspNone}</option>
                  {owaspOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={e.owaspApi} htmlFor="tpl-owasp-api">
                <Input
                  id="tpl-owasp-api"
                  value={owaspApi}
                  onChange={(ev) => setOwaspApi(ev.target.value)}
                  placeholder={e.owaspApiPlaceholder}
                />
              </Field>
              <Field label={e.cwe} htmlFor="tpl-cwe" hint={e.cweHint}>
                <Input
                  id="tpl-cwe"
                  mono
                  value={cwe}
                  onChange={(ev) => setCwe(ev.target.value)}
                  placeholder={e.cwePlaceholder}
                  spellCheck={false}
                />
              </Field>
              <Group label={e.vector}>
                <CvssInput value={vector} onChange={setVector} />
              </Group>
            </div>
          </Card>
        </div>
      </Stack>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(o) => !remove.isPending && setConfirmDelete(o)}
        title={e.removeTitle(initial?.title ?? '')}
        description={e.removeBody}
        confirmLabel={e.removeConfirm}
        cancelLabel={ui.common.actions.cancel}
        loading={remove.isPending}
        icon={<Trash2 aria-hidden="true" />}
        onConfirm={() => remove.mutate()}
      />
    </Page>
  );
}

/** Labelled group for editors that render their own controls (ArrayEditor, CvssInput). */
function Group({
  label,
  error,
  action,
  children,
}: {
  label: string;
  error?: React.ReactNode;
  /** Button at the right end of the label row; an ArrayEditor inside puts its Add there by itself. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const id = useId();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <div role="group" aria-labelledby={id} className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-end justify-between gap-3">
        <div id={id} className="text-xs font-semibold tracking-[0.02em] text-muted-foreground">
          {label}
        </div>
        <div ref={setSlot} className="flex-none empty:hidden">
          {action}
        </div>
      </div>
      <CardSlotCtx.Provider value={slot}>{children}</CardSlotCtx.Provider>
      {error && (
        <div role="alert" className="text-xs text-sev-critical">
          {error}
        </div>
      )}
    </div>
  );
}
