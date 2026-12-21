// Enumeration (engagement tab). Everything the tester found while mapping the
// target: run a tool against a scope asset (built-in checks or installed
// tools), import tool output, or add items by hand. Results feed the
// checklist builder ("Build coverage checklist from these results").
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Copy, ListChecks, Play, Plus, Radar, RefreshCw, Square, Trash2 } from '../components/icons';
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
import { ApplyChecklistDialog } from './checklists/apply-checklist-dialog';

const r = ui.recon;
const t = r.enumeration;

const errText = (e: unknown) => codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError);
const RUN_TONE: Record<EnumRun['status'], Tone> = { running: 'med', done: 'ok', failed: 'crit', cancelled: 'neutral' };

export function EnumerationTab({ engagementId }: { engagementId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [applyOpen, setApplyOpen] = useState(false);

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Muted>{itemsQ.isLoading ? t.loading : t.summary(items.length)}</Muted>
        <Button variant="outline" onClick={() => setApplyOpen(true)} disabled={items.length === 0}>
          <ListChecks aria-hidden="true" />
          {t.toChecklist}
        </Button>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] items-start gap-4">
        <RunPanel engagementId={engagementId} onStarted={() => qc.invalidateQueries({ queryKey: ['enum-runs', engagementId] })} />
        <RunsPanel engagementId={engagementId} runs={runsQ.data} loading={runsQ.isLoading} />
        <ImportPanel engagementId={engagementId} onDone={refresh} />
        <AddPanel engagementId={engagementId} onDone={refresh} />
      </div>

      <ResultsPanel
        engagementId={engagementId}
        items={items}
        loading={itemsQ.isLoading}
        onChanged={refresh}
        onError={(e) => toast.error(errText(e))}
      />

      <ApplyChecklistDialog engagementId={engagementId} open={applyOpen} onOpenChange={setApplyOpen} />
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
      }
    >
      {targetsQ.isLoading ? (
        <Skeleton className="h-[120px] rounded-xl" />
      ) : assets.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <Muted>{t.run.noTargets}</Muted>
          <Button asChild variant="outline" size="sm">
            <Link to={engagementTabHref(engagementId, 'scope')} className="no-underline">
              {ui.common.engagementTabs.scope}
            </Link>
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Field label={t.run.tool} htmlFor="enum-tool" hint={r.tools[tool].hint}>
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
          <div>
            <Button onClick={() => setConfirm(true)} disabled={!chosen || start.isPending || (avail ? !avail[tool] : false)}>
              <Play aria-hidden="true" />
              {t.run.start}
            </Button>
          </div>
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

function RunsPanel({ engagementId, runs, loading }: { engagementId: string; runs?: EnumRun[]; loading: boolean }) {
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
    <SectionCard title={t.runs.title}>
      {loading ? (
        <Skeleton className="h-[120px] rounded-xl" />
      ) : !runs?.length ? (
        <Muted>{t.runs.empty}</Muted>
      ) : (
        <ul className="m-stagger m-0 flex max-h-[300px] list-none flex-col gap-1 overflow-y-auto p-0">
          {runs.map((run) => (
            <li key={run.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5 text-sm">
              <Badge tone={RUN_TONE[run.status]}>{r.runStatus[run.status]}</Badge>
              <button
                type="button"
                className="min-w-0 flex-1 text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setOpenId(run.id)}
              >
                <span className="block truncate font-medium">{r.tools[run.tool]?.label ?? run.tool}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {run.target} · {relativeTime(run.startedAt)}
                  {run.status !== 'running' && ` · ${t.runs.items(run.itemCount)}`}
                  {run.error && ` · ${codeToText(run.error)}`}
                </span>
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
          ))}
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

function ImportPanel({ engagementId, onDone }: { engagementId: string; onDone: () => void }) {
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
    <SectionCard title={t.import.title} description={t.import.description}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t.import.format} htmlFor="enum-format">
            <Select id="enum-format" value={format} onChange={(e) => setFormat(e.target.value as ImportFormat)}>
              {IMPORT_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {r.formats[f]}
                </option>
              ))}
            </Select>
          </Field>
          {format === 'lines' && (
            <Field label={t.import.kind} htmlFor="enum-lines-kind">
              <Select id="enum-lines-kind" value={kind} onChange={(e) => setKind(e.target.value as EnumKind)}>
                {ENUM_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {r.kindOne[k]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <FileDrop
          size="sm"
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
    <SectionCard title={t.add.title}>
      <form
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
        <div>
          <Button type="submit" disabled={!value.trim() || add.isPending}>
            <Plus aria-hidden="true" />
            {t.add.submit}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}

// ------------------------------------------------------------- results

function ResultsPanel({
  engagementId,
  items,
  loading,
  onChanged,
  onError,
}: {
  engagementId: string;
  items: EnumItem[];
  loading: boolean;
  onChanged: () => void;
  onError: (e: unknown) => void;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<EnumKind | 'all'>('all');
  const [search, setSearch] = useState('');
  const [clearOpen, setClearOpen] = useState(false);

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
      action={
        items.length > 0 && (
          <div className="w-full sm:w-[280px]">
            <SearchInput aria-label={t.results.search} placeholder={t.results.search} value={search} onSearch={setSearch} />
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
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t.results.title}>
            {(['all', ...ENUM_KINDS] as const)
              .filter((k) => k === 'all' || counts[k])
              .map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={kind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    kind === k ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  {k === 'all' ? t.results.all : r.kinds[k]}
                  <span className="tabular-nums opacity-70">{k === 'all' ? items.length : counts[k]}</span>
                </button>
              ))}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button variant="outline" size="sm" onClick={copy} disabled={shown.length === 0}>
              <Copy aria-hidden="true" />
              {t.results.copy}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setClearOpen(true)}>
              <Trash2 aria-hidden="true" />
              {kind === 'all' ? t.results.clearAll : t.results.clear(r.kinds[kind])}
            </Button>
          </div>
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
                    <th className="w-10 px-3 py-2" aria-label={t.results.remove} />
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, 500).map((it) => (
                    <tr key={it.id} className="border-b border-input last:border-0 hover:bg-muted/50">
                      {kind === 'all' && <td className="whitespace-nowrap px-3 py-2 text-[13px] text-muted-foreground">{r.kindOne[it.kind]}</td>}
                      <td className="max-w-[420px] break-all px-3 py-2">
                        <Mono className={cn(it.kind === 'lead' && 'text-sev-high')}>{it.value}</Mono>
                      </td>
                      <td className="max-w-[360px] break-words px-3 py-2 text-[13px] text-muted-foreground">{it.detail}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-[13px] text-muted-foreground">
                        {r.sources[it.source]}
                        {it.tool && ` · ${r.tools[it.tool]?.label ?? r.formats[it.tool] ?? it.tool}`}
                      </td>
                      <td className="px-1 py-1">
                        <Tooltip label={t.results.remove}>
                          <Button variant="ghost" size="icon" aria-label={t.results.remove} onClick={() => remove.mutate(it.id)}>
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
          {shown.length > 500 && <Muted>{ui.common.state.showing(500, shown.length)}</Muted>}
        </div>
      )}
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
