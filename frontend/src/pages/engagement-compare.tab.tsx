import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Filter } from '../components/icons';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { ui } from '@vapt/content';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import type { Round, Snapshot } from '../lib/types';
import { Badge, type Tone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { Select } from '../components/ui/select';
import { SearchInput } from '../components/ui/search-input';
import { Switch } from '../components/ui/switch';
import { Skeleton, TableSkeleton } from '../components/ui/misc';
import { Sheet, SheetContent } from '../components/ui/sheet';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge } from '../components/status-badge';
import { EmptyState, ErrorState, Field, Mono, Muted, Stack } from '../components/page';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { isLive } from '../lib/status';
import { PagedRows } from '../components/ui/table-pager';

/** A round's snapshot as listSnapshots returns it (no steps / evidence). */
type SnapLite = {
  findingId: string;
  status: string;
  severity: string;
  cvssScore: number;
  cvssVector: string;
  description: string[];
  impact: string[];
  roundNote: string | null;
  finding: { id: string; code: string; title: string; shortTitle: string | null };
};

type Kind = 'new' | 'dropped' | 'closed' | 'reopened' | 'status' | 'score' | 'text' | 'unchanged';
type Row = {
  findingId: string;
  code: string;
  title: string;
  from: SnapLite | null;
  to: SnapLite | null;
  kind: Kind;
};
type Filter = 'changed' | 'all' | Kind;

const KIND_TONE: Record<Kind, Tone> = {
  new: 'crit',
  reopened: 'pur',
  closed: 'ok',
  dropped: 'neutral',
  status: 'med',
  score: 'high',
  text: 'low',
  unchanged: 'neutral',
};
const KIND_ORDER: Kind[] = ['reopened', 'new', 'closed', 'status', 'score', 'text', 'dropped', 'unchanged'];

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** How a finding moved between the two rounds. Derived on read, never stored. */
function kindOf(from: SnapLite | null, to: SnapLite | null): Kind {
  if (!from) return 'new';
  if (!to) return 'dropped';
  if (from.status !== 'Closed' && to.status === 'Closed') return 'closed';
  if (from.status === 'Closed' && isLive(to.status)) return 'reopened';
  if (from.status !== to.status) return 'status';
  if (from.cvssScore !== to.cvssScore || from.cvssVector !== to.cvssVector) return 'score';
  if (!same(from.description, to.description) || !same(from.impact, to.impact) || (from.roundNote ?? '') !== (to.roundNote ?? ''))
    return 'text';
  return 'unchanged';
}

/**
 * Round-to-round compare (L11). Every finding in either round is one row
 * with its status and score in both rounds and what changed; a row opens a
 * bottom sheet with a field-by-field comparison of the two snapshots.
 */
export function CompareTab({ engagementId }: { engagementId: string }) {
  const t = ui.engagement.compare;
  const roundsQ = useQuery({
    queryKey: ['rounds', engagementId],
    queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/listRounds`),
  });
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [filter, setFilter] = useState<Filter>('changed');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  // Default: the earliest round as From, the latest as To.
  useEffect(() => {
    if (!roundsQ.data || roundsQ.data.length < 2) return;
    if (!fromId) setFromId(roundsQ.data[0].id);
    if (!toId) setToId(roundsQ.data[roundsQ.data.length - 1].id);
  }, [roundsQ.data, fromId, toId]);

  const sameRound = !!fromId && fromId === toId;
  const fromQ = useQuery({
    queryKey: ['snapshots', fromId],
    queryFn: () => api.get<SnapLite[]>(`/rounds/${fromId}/listSnapshots`),
    enabled: !!fromId && !sameRound,
  });
  const toQ = useQuery({
    queryKey: ['snapshots', toId],
    queryFn: () => api.get<SnapLite[]>(`/rounds/${toId}/listSnapshots`),
    enabled: !!toId && !sameRound,
  });

  const rows = useMemo<Row[]>(() => {
    if (!fromQ.data || !toQ.data) return [];
    const from = new Map(fromQ.data.map((s) => [s.findingId, s]));
    const to = new Map(toQ.data.map((s) => [s.findingId, s]));
    const ids = [...new Set([...from.keys(), ...to.keys()])];
    return ids
      .map((id) => {
        const a = from.get(id) ?? null;
        const b = to.get(id) ?? null;
        const f = (b ?? a)!.finding;
        return { findingId: id, code: f.code, title: f.shortTitle ?? f.title, from: a, to: b, kind: kindOf(a, b) };
      })
      .sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind) || x.code.localeCompare(y.code, undefined, { numeric: true }));
  }, [fromQ.data, toQ.data]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(KIND_ORDER.map((k) => [k, 0])) as Record<Kind, number>;
    for (const r of rows) c[r.kind] += 1;
    return c;
  }, [rows]);

  if (roundsQ.isLoading) {
    return (
      <div role="status" aria-label={t.loadingRounds} className="flex gap-3">
        <Skeleton className="h-10 w-[180px]" />
        <Skeleton className="h-10 w-[180px]" />
      </div>
    );
  }
  if (roundsQ.isError) return <ErrorState onRetry={() => roundsQ.refetch()} />;
  const rounds = roundsQ.data ?? [];
  if (rounds.length < 2) return <EmptyState title={t.needTwoTitle} body={t.needTwoBody} />;

  const fromRound = rounds.find((r) => r.id === fromId);
  const toRound = rounds.find((r) => r.id === toId);
  const roundOptions = rounds.map((r) => (
    <option key={r.id} value={r.id}>
      {ui.common.round.option(r.label, r.status === 'issued' ? ui.common.round.issued : ui.common.round.draft)}
    </option>
  ));

  const needle = search.trim().toLowerCase();
  const changedCount = rows.length - counts.unchanged;
  const shown = rows.filter(
    (r) =>
      (filter === 'all' || (filter === 'changed' ? r.kind !== 'unchanged' : r.kind === filter)) &&
      (!needle || r.code.toLowerCase().includes(needle) || r.title.toLowerCase().includes(needle)),
  );
  const loading = fromQ.isLoading || toQ.isLoading;
  const open = rows.find((r) => r.findingId === openId) ?? null;

  const chips: Array<{ key: Filter; label: string; n: number }> = [
    { key: 'changed', label: t.filters.changed, n: changedCount },
    ...KIND_ORDER.filter((k) => counts[k] > 0).map((k) => ({ key: k as Filter, label: t.kinds[k], n: counts[k] })),
    { key: 'all', label: t.filters.all, n: rows.length },
  ];
  const active = chips.find((c) => c.key === filter) ?? chips[0]!;

  return (
    <Stack>
      <SectionCard
        title={t.title}
        description={t.description}
        action={
          <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
            <Field label={t.from} htmlFor="compare-from" className="min-w-0 flex-1 sm:w-[170px] sm:flex-none">
              <Select id="compare-from" value={fromId} onChange={(e) => setFromId(e.target.value)}>
                {roundOptions}
              </Select>
            </Field>
            <ArrowRight className="mb-3 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <Field label={t.to} htmlFor="compare-to" className="min-w-0 flex-1 sm:w-[170px] sm:flex-none">
              <Select id="compare-to" value={toId} onChange={(e) => setToId(e.target.value)}>
                {roundOptions}
              </Select>
            </Field>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="relative shrink-0" aria-label={`${t.filters.label}: ${active.label}`} disabled={sameRound}>
                  <Filter className="size-4" aria-hidden />
                  {filter !== 'changed' && (
                    <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-primary ring-2 ring-card" aria-hidden />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[220px]">
                <DropdownMenuLabel>{t.filters.label}</DropdownMenuLabel>
                {chips.map((c) => (
                  <DropdownMenuCheckboxItem key={c.key} checked={filter === c.key} onCheckedChange={() => setFilter(c.key)}>
                    <span className="flex-1">{c.label}</span>
                    <span className="ml-4 tabular-nums text-muted-foreground">{c.n}</span>
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="w-full sm:w-[220px]">
              <SearchInput aria-label={t.search} placeholder={t.search} value={search} onSearch={setSearch} />
            </div>
          </div>
        }
      >
        {sameRound ? (
          <EmptyState title={t.sameTitle} body={t.sameBody} />
        ) : loading ? (
          <TableSkeleton rows={6} label={t.loading} />
        ) : fromQ.isError || toQ.isError ? (
          <ErrorState onRetry={() => { fromQ.refetch(); toQ.refetch(); }} />
        ) : (
          <div className="flex flex-col gap-3">
            {shown.length === 0 ? (
              <EmptyState title={rows.length && filter === 'changed' ? t.emptyTitle : t.noMatch} body={filter === 'changed' ? t.emptyBody(counts.unchanged) : undefined} />
            ) : (
              <PagedRows rows={shown} resetKey={[fromId, toId, filter, search]}>
                {(pageRows) => (
                  <Table style={{ minWidth: 760 }}>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">{t.cols.id}</TableHead>
                        <TableHead scope="col">{t.cols.finding}</TableHead>
                        <TableHead scope="col">{t.cols.status(fromRound?.label ?? '', toRound?.label ?? '')}</TableHead>
                        <TableHead scope="col">{t.cols.score}</TableHead>
                        <TableHead scope="col">{t.cols.change}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pageRows.map((r) => (
                        <TableRow key={r.findingId} className="cursor-pointer" onClick={() => setOpenId(r.findingId)}>
                          <TableHead scope="row" className="whitespace-nowrap">
                            <button
                              type="button"
                              className="font-mono text-[13px] font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                              aria-label={t.openDetails(r.code)}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenId(r.findingId);
                              }}
                            >
                              {r.code}
                            </button>
                          </TableHead>
                          <TableCell className="max-w-[320px]">
                            <span className="line-clamp-2">{r.title}</span>
                          </TableCell>
                          <TableCell>
                            <FromTo
                              from={r.from ? <StatusBadge status={r.from.status} /> : <Muted>{t.notInRound}</Muted>}
                              to={r.to ? <StatusBadge status={r.to.status} reopened={r.kind === 'reopened'} /> : <Muted>{t.notInRound}</Muted>}
                              changed={r.from?.status !== r.to?.status}
                            />
                          </TableCell>
                          <TableCell>
                            <FromTo
                              from={r.from ? <Mono>{r.from.cvssScore.toFixed(1)}</Mono> : <Muted>—</Muted>}
                              to={r.to ? <Mono>{r.to.cvssScore.toFixed(1)}</Mono> : <Muted>—</Muted>}
                              changed={r.from?.cvssScore !== r.to?.cvssScore}
                            />
                          </TableCell>
                          <TableCell>
                            <Badge tone={KIND_TONE[r.kind]}>{t.kinds[r.kind]}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </PagedRows>
            )}
          </div>
        )}
      </SectionCard>

      <CompareSheet
        engagementId={engagementId}
        row={open}
        fromRound={fromRound}
        toRound={toRound}
        onClose={() => setOpenId(null)}
      />
    </Stack>
  );
}

function FromTo({ from, to, changed }: { from: React.ReactNode; to: React.ReactNode; changed: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={cn(changed && 'opacity-60')}>{from}</span>
      {changed && (
        <>
          <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
          {to}
        </>
      )}
    </span>
  );
}

// ------------------------------------------------------------- detail sheet

type FieldRow = { label: string; from: React.ReactNode; to: React.ReactNode; changed: boolean };

/** Field-by-field comparison of one finding's two snapshots. */
function CompareSheet({
  engagementId,
  row,
  fromRound,
  toRound,
  onClose,
}: {
  engagementId: string;
  row: Row | null;
  fromRound?: Round;
  toRound?: Round;
  onClose: () => void;
}) {
  const t = ui.engagement.compare;
  const d = t.detail;
  const pri = ui.finding.remediation.priorities;
  const [onlyChanged, setOnlyChanged] = useState(false);
  const fromQ = useQuery({
    queryKey: ['round-finding', fromRound?.id, row?.findingId],
    queryFn: () => api.get<Snapshot>(`/rounds/${fromRound!.id}/getRoundFinding/${row!.findingId}`),
    enabled: !!row?.from && !!fromRound,
  });
  const toQ = useQuery({
    queryKey: ['round-finding', toRound?.id, row?.findingId],
    queryFn: () => api.get<Snapshot>(`/rounds/${toRound!.id}/getRoundFinding/${row!.findingId}`),
    enabled: !!row?.to && !!toRound,
  });
  const a = row?.from ? fromQ.data : undefined;
  const b = row?.to ? toQ.data : undefined;
  const loading = (!!row?.from && fromQ.isLoading) || (!!row?.to && toQ.isLoading);

  const none = <Muted>{t.notInRound}</Muted>;
  const empty = <Muted>—</Muted>;
  const paras = (p?: string[]) =>
    p && p.length ? (
      <div className="flex flex-col gap-2">
        {p.map((x, i) => (
          <p key={i} className="m-0 whitespace-pre-wrap break-words">
            {x}
          </p>
        ))}
      </div>
    ) : (
      empty
    );
  const text = (s?: string | null) => (s ? <p className="m-0 whitespace-pre-wrap break-words">{s}</p> : empty);
  const side = (has: boolean, node: () => React.ReactNode) => (has ? node() : none);

  const sections: Array<{ title: string; rows: FieldRow[] }> = row
    ? [
        {
          title: d.sections.rating,
          rows: [
            {
              label: d.status,
              from: side(!!a, () => <StatusBadge status={a!.status} />),
              to: side(!!b, () => <StatusBadge status={b!.status} reopened={row.kind === 'reopened'} />),
              changed: a?.status !== b?.status,
            },
            {
              label: d.severity,
              from: side(!!a, () => <SeverityBadge severity={a!.severity} />),
              to: side(!!b, () => <SeverityBadge severity={b!.severity} />),
              changed: a?.severity !== b?.severity,
            },
            {
              label: d.score,
              from: side(!!a, () => <Mono>{a!.cvssScore.toFixed(1)}</Mono>),
              to: side(!!b, () => <Mono>{b!.cvssScore.toFixed(1)}</Mono>),
              changed: a?.cvssScore !== b?.cvssScore,
            },
            {
              label: d.vector,
              from: side(!!a, () => <Mono className="break-all">{a!.cvssVector}</Mono>),
              to: side(!!b, () => <Mono className="break-all">{b!.cvssVector}</Mono>),
              changed: a?.cvssVector !== b?.cvssVector,
            },
          ],
        },
        {
          title: d.sections.writeUp,
          rows: [
            { label: d.description, from: side(!!a, () => paras(a!.description)), to: side(!!b, () => paras(b!.description)), changed: !same(a?.description, b?.description) },
            { label: d.impact, from: side(!!a, () => paras(a!.impact)), to: side(!!b, () => paras(b!.impact)), changed: !same(a?.impact, b?.impact) },
            { label: d.expected, from: side(!!a, () => text(a!.expectedResult)), to: side(!!b, () => text(b!.expectedResult)), changed: (a?.expectedResult ?? '') !== (b?.expectedResult ?? '') },
            { label: d.actual, from: side(!!a, () => text(a!.actualResult)), to: side(!!b, () => text(b!.actualResult)), changed: (a?.actualResult ?? '') !== (b?.actualResult ?? '') },
            { label: d.roundNote, from: side(!!a, () => text(a!.roundNote)), to: side(!!b, () => text(b!.roundNote)), changed: (a?.roundNote ?? '') !== (b?.roundNote ?? '') },
          ],
        },
        {
          title: d.sections.testing,
          rows: [
            {
              label: d.steps,
              from: side(!!a, () => <StepList steps={a!.steps} />),
              to: side(!!b, () => <StepList steps={b!.steps} />),
              changed: !same(a?.steps?.map((s) => [s.text, s.command ?? '']), b?.steps?.map((s) => [s.text, s.command ?? ''])),
            },
            {
              label: d.remediation,
              from: side(!!a, () => <RemediationList items={a!.remediation} labels={pri} />),
              to: side(!!b, () => <RemediationList items={b!.remediation} labels={pri} />),
              changed: !same(a?.remediation?.map((r) => [r.priority, r.text]), b?.remediation?.map((r) => [r.priority, r.text])),
            },
            {
              label: d.evidence,
              from: side(!!a, () => <EvidenceList items={a!.evidence} />),
              to: side(!!b, () => <EvidenceList items={b!.evidence} />),
              changed: !same(a?.evidence?.map((e) => e.sha256), b?.evidence?.map((e) => e.sha256)),
            },
          ],
        },
      ]
    : [];
  const changedFields = sections.reduce((n, s) => n + s.rows.filter((r) => r.changed).length, 0);

  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      {row && (
        <SheetContent title={`${row.code} · ${row.title}`} description={d.description_(fromRound?.label ?? '', toRound?.label ?? '')}>
          {loading ? (
            <Skeleton className="h-[320px] rounded-xl" />
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={KIND_TONE[row.kind]}>{t.kinds[row.kind]}</Badge>
                  <Muted>{d.changedFields(changedFields)}</Muted>
                </div>
                <label className="flex items-center gap-2 text-[13px] font-medium">
                  <Switch checked={onlyChanged} onCheckedChange={setOnlyChanged} aria-label={d.onlyChanged} />
                  {d.onlyChanged}
                </label>
              </div>

              {sections.map((s) => {
                const list = onlyChanged ? s.rows.filter((r) => r.changed) : s.rows;
                if (list.length === 0) return null;
                return (
                  <section key={s.title} className="flex flex-col gap-2">
                    <h3 className="m-0 text-[13px] font-semibold text-muted-foreground">{s.title}</h3>
                    <div className="overflow-hidden rounded-xl border border-border">
                      {/* Column heads: field · From round · To round. */}
                      <div className="hidden grid-cols-[150px_1fr_1fr] gap-3 border-b border-border bg-th px-3 py-2 text-xs font-semibold text-muted-foreground md:grid">
                        <span>{d.field}</span>
                        <span>{fromRound?.label}</span>
                        <span>{toRound?.label}</span>
                      </div>
                      {list.map((f) => (
                        <div
                          key={f.label}
                          className={cn(
                            'grid gap-2 border-b border-border px-3 py-2.5 text-sm last:border-0 md:grid-cols-[150px_1fr_1fr] md:gap-3',
                            f.changed && 'bg-[color-mix(in_srgb,rgb(var(--c-med))_7%,rgb(var(--card)))]',
                          )}
                        >
                          <div className="flex items-start gap-2 text-[13px] font-medium">
                            {f.label}
                            {f.changed && <Badge tone="med">{d.changed}</Badge>}
                          </div>
                          <div className="min-w-0">
                            <span className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground md:hidden">{fromRound?.label}</span>
                            {f.from}
                          </div>
                          <div className="min-w-0">
                            <span className="mb-1 block text-[11px] font-semibold uppercase text-muted-foreground md:hidden">{toRound?.label}</span>
                            {f.to}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}

              <div className="flex flex-wrap justify-end gap-2">
                {row.from && fromRound && (
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/engagements/${engagementId}/rounds/${fromRound.id}/findings/${row.findingId}`}>{d.openIn(fromRound.label)}</Link>
                  </Button>
                )}
                {row.to && toRound && (
                  <Button asChild size="sm">
                    <Link to={`/engagements/${engagementId}/rounds/${toRound.id}/findings/${row.findingId}`}>{d.openIn(toRound.label)}</Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      )}
    </Sheet>
  );
}

function StepList({ steps }: { steps: Snapshot['steps'] }) {
  if (!steps?.length) return <Muted>—</Muted>;
  return (
    <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5">
      {steps.map((s, i) => (
        <li key={i} className="break-words">
          {s.text}
          {s.command && <pre className="m-0 mt-1 whitespace-pre-wrap break-all rounded-lg bg-muted p-2 font-mono text-[12px]">{s.command}</pre>}
        </li>
      ))}
    </ol>
  );
}

function RemediationList({ items, labels }: { items: Snapshot['remediation']; labels: Record<string, string> }) {
  if (!items?.length) return <Muted>—</Muted>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {items.map((r, i) => (
        <li key={i} className="break-words">
          <span className="mr-1.5 text-xs font-semibold text-muted-foreground">{labels[r.priority] ?? r.priority}</span>
          {r.text}
        </li>
      ))}
    </ul>
  );
}

function EvidenceList({ items }: { items: Snapshot['evidence'] }) {
  const d = ui.engagement.compare.detail;
  if (!items?.length) return <Muted>—</Muted>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.map((e) => (
        <li key={e.id} className="flex items-start gap-2 break-words">
          <Badge tone={e.phase === 'after' ? 'ok' : 'neutral'} dot={false}>
            {e.phase === 'after' ? d.after : d.before}
          </Badge>
          <span className="min-w-0">{e.caption || <Muted>—</Muted>}</span>
        </li>
      ))}
    </ul>
  );
}
