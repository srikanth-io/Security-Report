import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { reconApi } from '../lib/recon';
import { ui } from '@security-report/content';
import type { Round } from '../lib/types';
import { Select } from './ui/select';
import { RoundBadge } from './status-badge';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
import { RevealReserve } from './ui/reveal-text';
import { HeaderActionsSlot } from './header-actions';
import { ClientLogo } from './client-logo';

// Engagement header card: shared by every engagement screen and the finding
// editor. Name, "[Client] · reference · environment", the round selector
// with its status badge, then the tab row. Tab state lives in the URL:
//   /engagements/:id?tab=<key>&round=<roundId>
// In the order of the work: prepare, test, report, then compare the rounds.
export const ENGAGEMENT_TABS = [
  'overview',
  'workspace',
  'scope',
  'enumeration',
  'coverage',
  'findings',
  'narrative',
  'roadmap',
  'preview',
  'matrix',
  'compare',
] as const;
export type EngagementTab = (typeof ENGAGEMENT_TABS)[number];

export function engagementTabHref(engagementId: string, tab: EngagementTab, roundId?: string): string {
  const q = new URLSearchParams();
  if (tab !== 'overview') q.set('tab', tab);
  if (roundId) q.set('round', roundId);
  const s = q.toString();
  return `/engagements/${engagementId}${s ? `?${s}` : ''}`;
}

export function EngagementHeader({
  engagementId,
  title,
  meta,
  rounds,
  roundId,
  onRoundChange,
  activeTab,
  actions,
  client,
}: {
  engagementId: string;
  /** The engagement's client: its logo is shown beside the title. */
  client?: { id: string; name: string; shortCode: string; logoBlobId?: string | null; updatedAt?: string };
  /** Extra header buttons, shown before the round selector. */
  actions?: React.ReactNode;
  title: string;
  /** Already-filtered parts: client name, client reference, environment. */
  meta: Array<string | null | undefined>;
  rounds: Round[];
  roundId: string;
  /** Omit to render the selector disabled (e.g. inside the finding editor). */
  onRoundChange?: (roundId: string) => void;
  activeTab: EngagementTab;
}) {
  const t = ui.common;
  const navigate = useNavigate();
  const active = rounds.find((r) => r.id === roundId);
  const metaText = meta.filter(Boolean).join(' · ');
  // Enumerated item count beside the Enumeration tab (shares the tab's cache).
  const enumQ = useQuery({ queryKey: ['enum-items', engagementId], queryFn: () => reconApi.items(engagementId), enabled: !!engagementId });
  const enumCount = enumQ.data?.length ?? 0;
  return (
    <div data-selectable className="surface rounded-3xl p-card">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          {client && <ClientLogo client={{ ...client, hasLogo: !!client.logoBlobId }} size="lg" className="max-sm:hidden" />}
          <div className="min-w-0">
          <h1 className="m-0 font-display text-[22px] font-bold leading-tight tracking-[-0.03em] sm:text-[28px] sm:leading-normal">{title}</h1>
          {(metaText || active) && (
            // Meta line, then the round status badge right after it.
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              {metaText && <span>{metaText}</span>}
              {active && <RoundBadge status={active.status} locked={active.status === 'issued'} />}
            </div>
          )}
          </div>
        </div>
          {/* The open tab's buttons, then the round selector. Hidden while it holds neither. */}
          <RevealReserve className="w-full flex-wrap gap-2.5 sm:w-auto [&:not(:has(button))]:hidden">
            <HeaderActionsSlot />
            {actions}
            {active && (
            <div className="min-w-[130px] flex-1 sm:w-40 sm:flex-none">
              <Select
                aria-label={t.round.selector}
                value={roundId}
                disabled={!onRoundChange}
                onChange={(e) => onRoundChange?.(e.target.value)}
              >
                {rounds.map((r) => (
                  <option key={r.id} value={r.id}>
                    {t.round.option(r.label, r.status === 'issued' ? t.round.issued : t.round.draft)}
                  </option>
                ))}
              </Select>
            </div>
            )}
          </RevealReserve>
      </div>
      {/* Eleven tabs do not fit a phone: there they are one list. */}
      <div className="sm:hidden">
        <Select
          aria-label={t.engagementTabs.nav}
          value={activeTab}
          onChange={(e) => navigate(engagementTabHref(engagementId, e.target.value as EngagementTab, roundId || undefined))}
        >
          {ENGAGEMENT_TABS.map((key) => (
            <option key={key} value={key}>
              {t.engagementTabs[key]}
            </option>
          ))}
        </Select>
      </div>
      <Tabs value={activeTab} className="max-sm:hidden">
        <TabsList variant="plain" aria-label={t.engagementTabs.nav} className="flex w-full flex-wrap gap-1 rounded-xl bg-muted p-1">
          {ENGAGEMENT_TABS.map((key) => (
            <TabsTrigger
              key={key}
              value={key}
              asChild
              className="h-[34px] flex-1 rounded-md px-3.5 max-xl:px-2 text-[13px] font-semibold text-muted-foreground after:hidden hover:text-foreground data-[state=active]:text-primary"
            >
              <Link to={engagementTabHref(engagementId, key, roundId || undefined)} className="no-underline">
                {t.engagementTabs[key]}
                {key === 'enumeration' && enumCount > 0 && (
                  <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-input px-1.5 text-[11px] font-semibold tabular-nums" aria-hidden="true">
                    {enumCount}
                  </span>
                )}
              </Link>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
