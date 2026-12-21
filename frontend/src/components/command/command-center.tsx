// Command center (Ctrl K): one box that finds anything in the product and runs
// any action. Results come from the lists the app already loads — findings
// of every engagement, engagements and their sections, clients, library
// templates — plus the static commands in commands.ts. Arrow keys move,
// Enter opens, Escape closes. Free text can always fall through to /search.
import * as React from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CornerDownLeft, FileText, Folder, Layers, Search, Shield, Building2, ArrowUp, ArrowDown } from 'lucide-react';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import type { Client } from '../../lib/types';
import { cn } from '../../lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { Kbd } from '../ui/kbd';
import { Spinner } from '../ui/spinner';
import { StatusBadge } from '../status-badge';
import { ENGAGEMENT_TABS, engagementTabHref } from '../engagement-header';
import { useEngagementRows } from '../home/use-engagement-rows';
import { COMMANDS, matches, type Command } from './commands';
import { useCommandCenter } from './command-provider';

const c = ui.common.command;
const PER_GROUP = 6;

type FindingRow = { id: string; code: string; title: string };
type Template = { id: string; title: string };

type Item = {
  id: string;
  group: keyof typeof c.groups;
  label: string;
  detail?: string;
  icon: React.ComponentType<{ className?: string }>;
  keys?: [string, string];
  badge?: React.ReactNode;
  mono?: string;
  select: () => void;
};

export function CommandCenter() {
  const { open, setOpen } = useCommandCenter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {open && <Palette />}
    </Dialog>
  );
}

function Palette() {
  const { run, ctx, setOpen } = useCommandCenter();
  const [query, setQuery] = React.useState('');
  const [active, setActive] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  const q = query.trim();

  // Data sources load when the palette opens and stay cached (react-query).
  const engagements = useEngagementRows();
  const clients = useQuery({ queryKey: ['clients'], queryFn: () => api.get<Client[]>('/clients/listClients', { quiet: true }) });
  const library = useQuery({ queryKey: ['library'], queryFn: () => api.get<Template[]>('/library/listLibraryFindings', { quiet: true }) });
  const findingQueries = useQueries({
    queries: engagements.rows.map(({ engagement }) => ({
      queryKey: ['findings', engagement.id],
      queryFn: () => api.get<FindingRow[]>(`/engagements/${engagement.id}/listFindings`, { quiet: true }),
      enabled: q.length > 0,
    })),
  });
  const loading =
    q.length > 0 &&
    (engagements.isLoading || clients.isLoading || library.isLoading || findingQueries.some((x) => x.isLoading));

  const go = (to: string) => () => {
    setOpen(false);
    ctx.navigate(to);
  };
  const fromCommand = (cmd: Command): Item => ({
    id: cmd.id,
    group: cmd.group,
    label: cmd.label,
    icon: cmd.icon,
    keys: cmd.keys,
    select: () => run(cmd),
  });

  const items: Item[] = React.useMemo(() => {
    if (!q) return COMMANDS.map(fromCommand);
    const out: Item[] = [];
    const push = (list: Item[]) => out.push(...list.slice(0, PER_GROUP));

    push(
      engagements.rows.flatMap(({ engagement, round, snapshots }, i) =>
        (findingQueries[i]?.data ?? [])
          .filter((f) => matches(q, f.code, f.title, engagement.title))
          .map((f) => {
            const snap = snapshots.find((s) => s.findingId === f.id);
            return {
              id: `finding-${f.id}`,
              group: 'findings' as const,
              label: f.title,
              mono: f.code,
              detail: engagement.title,
              icon: Shield,
              badge: snap ? <StatusBadge status={snap.status} /> : undefined,
              select: go(
                round && snap
                  ? `/engagements/${engagement.id}/rounds/${round.id}/findings/${f.id}`
                  : engagementTabHref(engagement.id, 'findings', round?.id),
              ),
            };
          }),
      ),
    );
    push(
      engagements.rows
        .filter(({ engagement: e }) => matches(q, e.title, e.targetName, e.client.name))
        .map(({ engagement: e, round }) => ({
          id: `eng-${e.id}`,
          group: 'engagements' as const,
          label: e.title,
          detail: [e.client.name, e.targetName, round?.label].filter(Boolean).join(' · '),
          icon: Folder,
          select: go(`/engagements/${e.id}`),
        })),
    );
    // "acme findings", "portal roadmap": an engagement plus a section name.
    push(
      engagements.rows.flatMap(({ engagement: e, round }) =>
        ENGAGEMENT_TABS.filter((tab) => tab !== 'overview')
          .filter((tab) => {
            const label = ui.common.engagementTabs[tab];
            const words = q.toLowerCase().split(/\s+/).filter(Boolean);
            return (
              words.length > 1 &&
              words.some((w) => label.toLowerCase().includes(w)) &&
              matches(q, e.title, e.client.name, label)
            );
          })
          .map((tab) => ({
            id: `tab-${e.id}-${tab}`,
            group: 'sections' as const,
            label: c.section(e.title, ui.common.engagementTabs[tab]),
            icon: Layers,
            select: go(engagementTabHref(e.id, tab, round?.id)),
          })),
      ),
    );
    push(
      (clients.data ?? [])
        .filter((cl) => matches(q, cl.name, cl.shortCode))
        .map((cl) => ({
          id: `client-${cl.id}`,
          group: 'clients' as const,
          label: cl.name,
          mono: cl.shortCode,
          icon: Building2,
          select: go(`/clients/${cl.id}`),
        })),
    );
    push(
      (library.data ?? [])
        .filter((x) => matches(q, x.title))
        .map((x) => ({
          id: `lib-${x.id}`,
          group: 'library' as const,
          label: x.title,
          icon: FileText,
          select: go(`/library?template=${encodeURIComponent(x.id)}`),
        })),
    );
    push(COMMANDS.filter((cmd) => matches(q, cmd.label, cmd.keywords)).map(fromCommand));
    out.push({
      id: 'search-all',
      group: 'search',
      label: c.searchAll(q),
      icon: Search,
      select: go(`/search?q=${encodeURIComponent(q)}`),
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, engagements.rows, findingQueries, clients.data, library.data]);

  React.useEffect(() => setActive(0), [q]);
  const current = Math.min(active, items.length - 1);

  // Keep the highlighted row in view while moving with the keyboard.
  React.useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[current]?.select();
    }
  };

  let lastGroup = '';
  return (
    <DialogContent
      className="top-[42%] max-w-[640px] gap-0 overflow-hidden p-0"
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).querySelector('input')?.focus();
      }}
    >
      <DialogTitle className="sr-only">{c.title}</DialogTitle>
      <DialogDescription className="sr-only">{c.placeholder}</DialogDescription>
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <input
          role="combobox"
          aria-expanded="true"
          aria-controls="command-list"
          aria-activedescendant={items[current] ? `cmd-${items[current].id}` : undefined}
          aria-label={c.title}
          placeholder={c.placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          className="h-14 w-full border-0 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
        />
        {loading && <Spinner size={18} label={c.loading} />}
        <Kbd className="shrink-0">Esc</Kbd>
      </div>

      <div ref={listRef} id="command-list" role="listbox" aria-label={c.title} className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
        {items.length === 0 && <div className="px-3 py-8 text-center text-sm text-muted-foreground">{c.empty(q)}</div>}
        {items.map((item, idx) => {
          const heading = item.group !== lastGroup ? c.groups[item.group] : null;
          lastGroup = item.group;
          const Icon = item.icon;
          const on = idx === current;
          return (
            <React.Fragment key={item.id}>
              {heading && (
                <div role="presentation" className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground first:pt-1">
                  {heading}
                </div>
              )}
              <div
                id={`cmd-${item.id}`}
                role="option"
                aria-selected={on}
                data-idx={idx}
                onMouseMove={() => active !== idx && setActive(idx)}
                onClick={() => item.select()}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                  on ? 'bg-muted text-foreground' : 'text-foreground/90',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card transition-transform duration-200 [&_svg]:size-4',
                    on && 'scale-105',
                  )}
                >
                  <Icon />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    {item.mono && <span className="font-mono text-[12px] text-muted-foreground">{item.mono}</span>}
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  {item.detail && <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>}
                </span>
                {item.badge}
                {item.keys && (
                  <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground" aria-hidden="true">
                    <Kbd>{item.keys[0]}</Kbd>
                    <Kbd>{item.keys[1]}</Kbd>
                  </span>
                )}
                {on && <CornerDownLeft aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <Kbd><ArrowUp className="size-3" /></Kbd>
          <Kbd><ArrowDown className="size-3" /></Kbd>
          {c.hints.navigate}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd><CornerDownLeft className="size-3" /></Kbd>
          {c.hints.open}
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          {c.hints.close}
        </span>
      </div>
    </DialogContent>
  );
}
