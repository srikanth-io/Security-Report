// Enumeration (engagement tab). Everything the tester found while mapping the
// target: run a tool against a scope asset (built-in checks or installed
// tools), import tool output, or add items by hand. Results feed the
// checklist builder ("Build coverage checklist from these results").
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Copy, ListChecks, Play, Plus, Radar, RefreshCw, Square, Trash2, ArrowRight, X } from '../components/icons';
import { ui } from '@vapt/content';
import { ApiError, api } from '../lib/api';
import { cn, codeToText } from '../lib/utils';
import {
  ENUM_KINDS,
  ENUM_TOOLS,
  IMPORT_FORMATS,
  reconApi,
  type EnumItem,
  type EnumKind,
  type EnumRun,
  type EnumTool,
  type ImportFormat,
} from '../lib/recon';
import { useToast } from '../providers/toast.provider';
import { Button } from '../components/ui/button';
import { TablePager, usePaged } from '../components/ui/table-pager';
import { SectionCard } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { SearchInput } from '../components/ui/search-input';
import { Textarea } from '../components/ui/textarea';
import { Select } from '../components/ui/select';
import { Badge, type Tone } from '../components/ui/badge';
import { Skeleton } from '../components/ui/misc';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Sheet, SheetContent } from '../components/ui/sheet';
import { Tooltip } from '../components/ui/tooltip';
import { FileDrop } from '../components/file-drop';
import { EmptyState, Field, Mono, Muted, Stack } from '../components/page';
import { engagementTabHref } from '../components/engagement-header';
import { relativeTime } from '../components/home/format';
import { formatDateTime } from '../components/finding/format';
import { ApplyChecklistDialog } from './checklists/apply-checklist-dialog';

const r = ui.recon;
const t = r.enumeration;

const errText = (e: unknown) => codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError);
const RUN_TONE: Record<EnumRun['status'], Tone> = { running: 'med', done: 'ok', failed: 'crit', cancelled: 'neutral' };

/**
 * "Build checklist" icon for the engagement header (Enumeration tab only,
 * before the round selector): applies a checklist to Coverage from everything
 * enumerated so far. Shares the tab's ['enum-items'] cache.
 */
export function BuildChecklistButton({ engagementId }: { engagementId: string }) {
  const [open, setOpen] = useState(false);
  const itemsQ = useQuery({ queryKey: ['enum-items', engagementId], queryFn: () => reconApi.items(engagementId) });
  return (
    <>
      <Button variant="outline" size="icon" aria-label={t.toChecklistShort} onClick={() => setOpen(true)} disabled={!itemsQ.data?.length}>
        <ListChecks aria-hidden="true" />
      </Button>
      <ApplyChecklistDialog engagementId={engagementId} open={open} onOpenChange={setOpen} />
    </>
  );
}

export function EnumerationTab({ engagementId }: { engagementId: string }) {
  const qc = useQueryClient();
  const toast = useToast();

  const itemsQ = useQuery({ queryKey: ['enum-items', engagementId], queryFn: () => reconApi.items(engagementId) });
  const runsQ = useQuery({
    queryKey: ['enum-runs', engagementId],
    queryFn: () => reconApi.runs(engagementId, true),
    // Poll while a run is in progress; stop when none are.
    refetchInterval: (q) => ((q.state.data ?? []).some((x) => x.status === 'running') ? 2000 : false),
  });

  // When a run finishes, its items arrive: refresh the result list.
  const running = (runsQ.data ?? []).filter((x) => x.status === 'running').length;
  const lastRunning = useRef(0);
  useEffect(() => {
    if (running < lastRunning.current) {
      qc.invalidateQueries({ queryKey: ['enum-items', engagementId] });
      qc.invalidateQueries({ queryKey: ['enum-targets', engagementId] });
    }
    lastRunning.current = running;
  }, [running, qc, engagementId]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['enum-items', engagementId] });
    qc.invalidateQueries({ queryKey: ['enum-runs', engagementId] });
    qc.invalidateQueries({ queryKey: ['enum-targets', engagementId] });
  };

  const items = itemsQ.data ?? [];

  return (
    <Stack>

      {/* Two stacked columns stretched to one height, so no card leaves a
          hole: left Run a tool + Import, right Runs + Add manually. Runs grows
          to fill the right column (its list scrolls when long) and Import's
          drop zone grows to fill the left one. */}
      <div className="flex flex-wrap items-stretch gap-4">
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-4">
          <RunPanel engagementId={engagementId} onStarted={() => qc.invalidateQueries({ queryKey: ['enum-runs', engagementId] })} />
          <ImportPanel engagementId={engagementId} onDone={refresh} className="flex flex-1 flex-col" />
        </div>
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-4">
          <RunsPanel
            engagementId={engagementId}
            runs={runsQ.data}
            loading={runsQ.isLoading}
            className="flex flex-1 flex-col"
          />
          <AddPanel engagementId={engagementId} onDone={refresh} />
        </div>
      </div>

      <ResultsPanel
        engagementId={engagementId}
        items={items}
        runs={runsQ.data}
        loading={itemsQ.isLoading}
        onChanged={refresh}
        onError={(e) => toast.error(errText(e))}
      />
    </Stack>
  );
}

// ------------------------------------------------------------- run a tool

function RunPanel({ engagementId, onStarted }: { engagementId: string; onStarted: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const toolsQ = useQuery({ queryKey: ['recon-tools'], queryFn: reconApi.tools, staleTime: 60_000 });
  const targetsQ = useQuery({ queryKey: ['enum-targets', engagementId], queryFn: () => reconApi.targets(engagementId) });
  const [tool, setTool] = useState<EnumTool>('builtin-http');
  const [target, setTarget] = useState('');
  const [confirm, setConfirm] = useState(false);

  const assets = targetsQ.data?.assets ?? [];
  const discovered = targetsQ.data?.discovered ?? [];
  const chosen = target || assets[0] || '';
  const avail = toolsQ.data;

  const start = useMutation({
    mutationFn: () => api.post<EnumRun>(`/engagements/${engagementId}/startEnumRun`, { tool, target: chosen }),
    onSuccess: () => {
      toast.success(t.run.started, `${r.tools[tool].label} · ${chosen}`);
      setConfirm(false);
      onStarted();
    },
    onError: (e) => {
      setConfirm(false);
      toast.error(errText(e));
    },
  });

  return (
    <SectionCard
      title={t.run.title}
      description={t.run.description}
      action={
        <div className="flex shrink-0 items-center gap-2">
          <Tooltip label={t.run.refreshTools}>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.run.refreshTools}
              onClick={() => qc.invalidateQueries({ queryKey: ['recon-tools'] })}
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          </Tooltip>
          {/* Run lives in the card header, top right. */}
          {assets.length > 0 && (
            <Button size="icon" aria-label={t.run.start} onClick={() => setConfirm(true)} disabled={!chosen || start.isPending || (avail ? !avail[tool] : false)}>
              <Play aria-hidden="true" />
            </Button>
          )}
        </div>
      }
    >
      {targetsQ.isLoading ? (
        <Skeleton className="h-[120px] rounded-xl" />
      ) : assets.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <Muted>{t.run.noTargets}</Muted>
          <Button aria-label={ui.common.engagementTabs.scope} asChild variant="outline" size="icon-sm">
            <Link to={engagementTabHref(engagementId, 'scope')} className="no-underline">
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <Field label={t.run.tool} htmlFor="enum-tool">
            <Select id="enum-tool" value={tool} onChange={(e) => setTool(e.target.value as EnumTool)}>
              {ENUM_TOOLS.map((x) => (
                <option key={x} value={x} disabled={avail ? !avail[x] : false}>
                  {avail && !avail[x] ? `${r.tools[x].label} (${t.run.notInstalled})` : r.tools[x].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t.run.target} htmlFor="enum-target">
            <Select id="enum-target" value={chosen} onChange={(e) => setTarget(e.target.value)}>
              {[...assets, ...discovered].map((h) => (
                <option key={h} value={h}>
                  {discovered.includes(h) && !assets.includes(h) ? `${h}  ·  ${t.run.discoveredGroup}` : h}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t.run.confirmTitle}
        description={t.run.confirmBody(r.tools[tool].label, chosen)}
        confirmLabel={t.run.confirm}
        cancelLabel={ui.common.actions.cancel}
        destructive={false}
        loading={start.isPending}
        onConfirm={() => start.mutate()}
      />
    </SectionCard>
  );
}

// ------------------------------------------------------------- runs list

function RunsPanel({
  engagementId,
  runs,
  loading,
  className,
}: {
  engagementId: string;
  runs?: EnumRun[];
  loading: boolean;
  className?: string;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const outputQ = useQuery({
    queryKey: ['enum-run', engagementId, openId],
    queryFn: () => reconApi.run(engagementId, openId!),
    enabled: !!openId,
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['enum-runs', engagementId] });
  const cancel = useMutation({
    mutationFn: (id: string) => api.post(`/engagements/${engagementId}/cancelEnumRun/${id}`),
    onSuccess: invalidate,
    onError: (e) => toast.error(errText(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/engagements/${engagementId}/deleteEnumRun/${id}`),
    onSuccess: invalidate,
    onError: (e) => toast.error(errText(e)),
  });
  const open = runs?.find((x) => x.id === openId);

  return (
    <SectionCard
      title={t.runs.title}
      description={t.runs.description}
      className={className}
    >
      {loading ? (
        <Skeleton className="h-[120px] rounded-xl" />
      ) : !runs?.length ? (
        <Muted>{t.runs.empty}</Muted>
      ) : (
        <ul className="card-scroll m-stagger m-0 flex list-none flex-col gap-2 p-0">
          {runs.map((run) => {
            const tool = r.tools[run.tool];
            const label = tool?.label ?? run.tool;
            const secs = run.finishedAt ? Math.max(0, Math.round((Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000)) : null;
            return (
            // One row per run: tool + status, what it checks, then target,
            // when, how long and what it found. The row opens the output.
            <li key={run.id} className="flex items-start gap-3 rounded-lg bg-muted/50 p-3 text-sm transition-colors hover:bg-muted">
              <button
                type="button"
                className="group flex min-w-0 flex-1 flex-col gap-1 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                aria-label={t.runs.openOutput(label)}
                onClick={() => setOpenId(run.id)}
              >
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="truncate font-semibold underline-offset-4 group-hover:underline">{label}</span>
                  <Badge tone={RUN_TONE[run.status]}>{r.runStatus[run.status]}</Badge>
                  <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {run.tool.startsWith('builtin-') ? t.runs.builtIn : t.runs.installed}
                  </span>
                </span>
                {tool?.hint && (
                  <span className="line-clamp-2 text-[13px] text-muted-foreground">{tool.hint.replace(/ Built in\.$/, '')}</span>
                )}
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  <span className="break-all font-mono text-foreground">{run.target}</span>
                  <span aria-hidden="true">·</span>
                  <span title={formatDateTime(run.startedAt)}>{relativeTime(run.startedAt)}</span>
                  {secs !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{t.runs.took(secs)}</span>
                    </>
                  )}
                  {run.status !== 'running' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={cn(run.itemCount > 0 && 'font-medium text-foreground')}>{t.runs.items(run.itemCount)}</span>
                    </>
                  )}
                </span>
                {run.error && <span className="text-xs text-sev-critical">{codeToText(run.error)}</span>}
              </button>
              {run.status === 'running' ? (
                <Tooltip label={t.runs.cancel}>
                  <Button variant="ghost" size="icon" aria-label={t.runs.cancel} onClick={() => cancel.mutate(run.id)}>
                    <Square aria-hidden="true" />
                  </Button>
                </Tooltip>
              ) : (
                <Tooltip label={t.runs.remove}>
                  <Button variant="ghost" size="icon" aria-label={t.runs.remove} onClick={() => remove.mutate(run.id)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </Tooltip>
              )}
            </li>
            );
          })}
        </ul>
      )}
      <Sheet open={!!openId} onOpenChange={(o) => !o && setOpenId(null)}>
        {open && (
          <SheetContent
            title={t.runs.outputTitle(r.tools[open.tool]?.label ?? open.tool, open.target)}
            description={`${r.runStatus[open.status]} · ${t.runs.items(open.itemCount)}`}
          >
            {outputQ.isLoading ? (
              <Skeleton className="h-[300px] rounded-xl" />
            ) : (
              <pre className="m-0 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-muted p-3 font-mono text-[12px] leading-relaxed">
                {outputQ.data?.output || t.runs.noOutput}
              </pre>
            )}
          </SheetContent>
        )}
      </Sheet>
    </SectionCard>
  );
}

// ------------------------------------------------------------- import

function ImportPanel({ engagementId, onDone, className }: { engagementId: string; onDone: () => void; className?: string }) {
  const toast = useToast();
  const [format, setFormat] = useState<ImportFormat>('nmap-xml');
  const [kind, setKind] = useState<EnumKind>('subdomain');
  const [busy, setBusy] = useState<string | null>(null);

  const upload = async (files: File[]) => {
    for (const file of files) {
      setBusy(file.name);
      const form = new FormData();
      form.append('file', file);
      form.append('format', format);
      if (format === 'lines') form.append('kind', kind);
      try {
        const res = await api.upload<{ parsed: number; added: number }>(`/engagements/${engagementId}/importEnum`, form);
        toast.success(t.import.done(res.added, res.parsed), file.name);
      } catch (e) {
        toast.error(t.import.failed, errText(e));
      }
    }
    setBusy(null);
    onDone();
  };

  return (
    <SectionCard
      title={t.import.title}
      description={t.import.description}
      className={className}
      action={
        // Format (and, for a plain list, its item kind) at the header's right end.
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="w-full sm:w-[190px]">
            <Select id="enum-format" aria-label={t.import.format} value={format} onChange={(e) => setFormat(e.target.value as ImportFormat)}>
              {IMPORT_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {r.formats[f]}
                </option>
              ))}
            </Select>
          </div>
          {format === 'lines' && (
            <div className="w-full sm:w-[150px]">
              <Select id="enum-lines-kind" aria-label={t.import.kind} value={kind} onChange={(e) => setKind(e.target.value as EnumKind)}>
                {ENUM_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {r.kindOne[k]}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
      }
    >
      <div className="flex flex-1 flex-col gap-4">
        <FileDrop
          className="min-h-[200px] flex-1"
          onFiles={upload}
          accept=".xml,.json,.jsonl,.txt,.csv,.log"
          typesLabel="XML, JSON, JSONL, TXT"
          sizeLabel="20 MB"
          uploadingName={busy}
          paste={false}
        />
      </div>
    </SectionCard>
  );
}

// ------------------------------------------------------------- add by hand

function AddPanel({ engagementId, onDone }: { engagementId: string; onDone: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<EnumKind>('endpoint');
  const [value, setValue] = useState('');
  const [detail, setDetail] = useState('');
  const add = useMutation({
    mutationFn: () =>
      api.post(`/engagements/${engagementId}/createEnumItem`, { kind, value: value.trim(), detail: detail.trim() || undefined }),
    onSuccess: () => {
      toast.success(t.add.added, value.trim());
      setValue('');
      setDetail('');
      onDone();
    },
    onError: (e) => toast.error(errText(e)),
  });
  return (
    <SectionCard
      title={t.add.title}
      description={t.add.description}
      action={
        // Submits the form below from the card header (form attribute).
        <Button size="icon" aria-label={t.add.submit} type="submit" form="enum-add-form" loading={add.isPending} disabled={!value.trim() || add.isPending}>
          <Plus aria-hidden="true" />
        </Button>
      }
    >
      <form
        id="enum-add-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) add.mutate();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <Field label={t.add.kind} htmlFor="enum-add-kind">
            <Select id="enum-add-kind" value={kind} onChange={(e) => setKind(e.target.value as EnumKind)}>
              {ENUM_KINDS.map((k) => (
                <option key={k} value={k}>
                  {r.kindOne[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t.add.value} htmlFor="enum-add-value">
            <Input id="enum-add-value" value={value} onChange={(e) => setValue(e.target.value)} placeholder={t.add.valuePlaceholder} maxLength={500} />
          </Field>
        </div>
        <Field label={t.add.detail} htmlFor="enum-add-detail">
          <Textarea id="enum-add-detail" rows={2} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder={t.add.detailPlaceholder} maxLength={4000} />
        </Field>
      </form>
    </SectionCard>
  );
}

// ------------------------------------------------------------- results

function ResultsPanel({
  engagementId,
  items,
  runs,
  loading,
  onChanged,
  onError,
}: {
  engagementId: string;
  items: EnumItem[];
  runs?: EnumRun[];
  loading: boolean;
  onChanged: () => void;
  onError: (e: unknown) => void;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<EnumKind | 'all'>('all');
  const [search, setSearch] = useState('');
  const [clearOpen, setClearOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const openItem = items.find((it) => it.id === openId) ?? null;

  const counts = useMemo(() => {
    const c: Partial<Record<EnumKind, number>> = {};
    for (const it of items) c[it.kind] = (c[it.kind] ?? 0) + 1;
    return c;
  }, [items]);
  const needle = search.trim().toLowerCase();
  const shown = items.filter(
    (it) =>
      (kind === 'all' || it.kind === kind) &&
      (!needle || it.value.toLowerCase().includes(needle) || (it.detail ?? '').toLowerCase().includes(needle)),
  );
  const { pageRows, pager } = usePaged(shown, [kind, needle]);

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/engagements/${engagementId}/deleteEnumItem/${id}`),
    onSuccess: onChanged,
    onError,
  });
  const clear = useMutation({
    mutationFn: () =>
      api.del(`/engagements/${engagementId}/clearEnumItems${kind === 'all' ? '' : `?kind=${kind}`}`),
    onSuccess: () => {
      setClearOpen(false);
      onChanged();
    },
    onError,
  });

  const copy = async () => {
    await navigator.clipboard.writeText(shown.map((it) => it.value).join('\n'));
    toast.success(t.results.copied);
  };

  return (
    <SectionCard
      title={t.results.title}
      description={t.results.description}
      action={
        items.length > 0 && (
          // Top right: search, type filter, then copy / clear as icon buttons.
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="min-w-0 flex-1 sm:w-[240px] sm:flex-none">
              <SearchInput aria-label={t.results.search} placeholder={t.results.search} value={search} onSearch={setSearch} />
            </div>
            <div className="min-w-0 flex-1 sm:w-[210px] sm:flex-none">
              <Select aria-label={t.results.kindFilter} value={kind} onChange={(e) => setKind(e.target.value as EnumKind | 'all')}>
                {(['all', ...ENUM_KINDS] as const)
                  .filter((k) => k === 'all' || counts[k])
                  .map((k) => (
                    <option key={k} value={k}>
                      {`${k === 'all' ? t.results.all : r.kinds[k]} (${k === 'all' ? items.length : counts[k]})`}
                    </option>
                  ))}
              </Select>
            </div>
            <Tooltip label={t.results.copy}>
              <Button variant="outline" size="icon" aria-label={t.results.copy} onClick={copy} disabled={shown.length === 0}>
                <Copy aria-hidden="true" />
              </Button>
            </Tooltip>
            <Tooltip label={kind === 'all' ? t.results.clearAll : t.results.clear(r.kinds[kind])}>
              <Button variant="outline" size="icon" aria-label={kind === 'all' ? t.results.clearAll : t.results.clear(r.kinds[kind])} onClick={() => setClearOpen(true)}>
                <Trash2 aria-hidden="true" />
              </Button>
            </Tooltip>
          </div>
        )
      }
    >
      {loading ? (
        <Skeleton className="h-[200px] rounded-xl" />
      ) : items.length === 0 ? (
        <EmptyState icon={<Radar aria-hidden="true" />} title={t.results.empty} />
      ) : (
        <div className="flex flex-col gap-4">
          {shown.length === 0 ? (
            <Muted>{t.results.noMatch}</Muted>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-input">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-input bg-muted text-left text-[13px] text-muted-foreground">
                    {kind === 'all' && <th className="px-3 py-2 font-medium">{t.add.kind}</th>}
                    <th className="px-3 py-2 font-medium">{t.results.value}</th>
                    <th className="px-3 py-2 font-medium">{t.results.detail}</th>
                    <th className="px-3 py-2 font-medium">{t.results.source}</th>
                    <th className="row-actions-head w-10 px-3 py-2" aria-label={t.results.remove} />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((it) => (
                    <tr
                      key={it.id}
                      className="cursor-pointer border-b border-input last:border-0 hover:bg-muted/50"
                      onClick={() => setOpenId(it.id)}
                    >
                      {kind === 'all' && <td className="whitespace-nowrap px-3 py-2 text-[13px] text-muted-foreground">{r.kindOne[it.kind]}</td>}
                      <td className="max-w-[420px] break-all px-3 py-2">
                        {/* The value is the keyboard way into the details sheet. */}
                        <button
                          type="button"
                          className="break-all text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          aria-label={t.results.openDetails(it.value)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenId(it.id);
                          }}
                        >
                          <Mono className={cn(it.kind === 'lead' && 'text-sev-high')}>{it.value}</Mono>
                        </button>
                      </td>
                      <td className="max-w-[360px] break-words px-3 py-2 text-[13px] text-muted-foreground">{it.detail}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-[13px] text-muted-foreground">
                        {r.sources[it.source]}
                        {it.tool && ` · ${r.tools[it.tool]?.label ?? r.formats[it.tool] ?? it.tool}`}
                      </td>
                      <td className="row-actions px-1 py-1">
                        <Tooltip label={t.results.remove}>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t.results.remove}
                            onClick={(e) => {
                              e.stopPropagation();
                              remove.mutate(it.id);
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </Tooltip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {shown.length > 0 && <TablePager {...pager} />}
        </div>
      )}
      <ItemDetailsSheet
        item={openItem}
        run={openItem?.runId ? runs?.find((x) => x.id === openItem.runId) : undefined}
        onClose={() => setOpenId(null)}
        onCopy={async (v) => {
          await navigator.clipboard.writeText(v);
          toast.success(t.results.copied);
        }}
        onDelete={(id) => {
          remove.mutate(id);
          setOpenId(null);
        }}
      />
      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title={t.results.clearTitle}
        description={t.results.clearBody}
        confirmLabel={ui.common.actions.delete}
        cancelLabel={ui.common.actions.cancel}
        loading={clear.isPending}
        onConfirm={() => clear.mutate()}
      />
    </SectionCard>
  );
}

// ------------------------------------------------------------- item details

/** Everything known about one enumerated item, in a bottom sheet. */
function ItemDetailsSheet({
  item,
  run,
  onClose,
  onCopy,
  onDelete,
}: {
  item: EnumItem | null;
  run?: EnumRun;
  onClose: () => void;
  onCopy: (value: string) => void;
  onDelete: (id: string) => void;
}) {
  const d = t.results.details;
  // Tool output joins facts with " · "; one fact per line reads better.
  const facts = (item?.detail ?? '')
    .split(' · ')
    .map((x) => x.trim())
    .filter(Boolean);
  const toolLabel = item?.tool ? (r.tools[item.tool]?.label ?? r.formats[item.tool] ?? item.tool) : null;
  const meta: Array<[string, React.ReactNode]> = item
    ? [
        [d.type, r.kindOne[item.kind]],
        [d.source, r.sources[item.source]],
        ...(toolLabel ? ([[d.tool, toolLabel]] as Array<[string, React.ReactNode]>) : []),
        ...(run
          ? ([
              [d.runTarget, <Mono key="t">{run.target}</Mono>],
              [d.runStarted, formatDateTime(run.startedAt)],
            ] as Array<[string, React.ReactNode]>)
          : []),
        [d.added, `${formatDateTime(item.createdAt)} · ${relativeTime(item.createdAt)}`],
      ]
    : [];

  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      {item && (
        <SheetContent title={r.kindOne[item.kind]} description={d.description}>
          <div className="flex flex-col gap-5">
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="m-0 text-[13px] font-semibold text-muted-foreground">{d.value}</h3>
                <Button aria-label={d.copy} variant="outline" size="icon-sm" onClick={() => onCopy(item.value)}>
                  <Copy aria-hidden="true" />
                </Button>
              </div>
              <pre
                className={cn(
                  'm-0 whitespace-pre-wrap break-all rounded-xl bg-muted p-3 font-mono text-[13px] leading-relaxed',
                  item.kind === 'lead' && 'text-sev-high',
                )}
              >
                {item.value}
              </pre>
            </section>

            {facts.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="m-0 text-[13px] font-semibold text-muted-foreground">{d.detail}</h3>
                <ul className="m-0 flex list-none flex-col divide-y divide-border rounded-xl border border-border p-0">
                  {facts.map((f, i) => (
                    <li key={i} className="break-words px-3 py-2 text-sm">
                      {f}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-[13px] font-semibold text-muted-foreground">{d.about}</h3>
              <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3">
                {meta.map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-border p-3">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="m-0 mt-1 break-words text-sm font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <div className="flex justify-end gap-2">
              <Button size="icon" aria-label={ui.common.actions.close} variant="ghost" onClick={onClose}>
                <X aria-hidden="true" />
              </Button>
              <Button size="icon" aria-label={t.results.remove} variant="destructive" onClick={() => onDelete(item.id)}>
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}
