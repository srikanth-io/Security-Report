import { Link } from 'react-router-dom';
import { ui } from '@vapt/content';
import type { Round } from '../lib/types';
import { cn } from '../lib/utils';
import { Select } from './ui/select';
import { RoundBadge } from './status-badge';

// Engagement header card: shared by every engagement screen and the finding
// editor. Name, "[Client] · reference · environment", the round selector
// with its status badge, then the tab row. Tab state lives in the URL:
//   /engagements/:id?tab=<key>&round=<roundId>
export const ENGAGEMENT_TABS = [
  'overview',
  'scope',
  'coverage',
  'findings',
  'narrative',
  'roadmap',
  'matrix',
  'compare',
  'preview',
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
}: {
  engagementId: string;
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
  const active = rounds.find((r) => r.id === roundId);
  const metaText = meta.filter(Boolean).join(' · ');
  return (
    <div className="surface rounded-3xl px-[22px] pb-3 pt-5">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="m-0 font-display text-[28px] font-bold tracking-[-0.03em]">{title}</h1>
          {metaText && <div className="text-[13px] text-muted-foreground">{metaText}</div>}
        </div>
        {active && (
          <div className="flex items-center gap-2.5">
            <div className="w-40">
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
            <RoundBadge status={active.status} locked={active.status === 'issued'} />
          </div>
        )}
      </div>
      <nav aria-label={t.engagementTabs.nav} className="flex flex-wrap gap-0.5">
        {ENGAGEMENT_TABS.map((key) => (
          <Link
            key={key}
            to={engagementTabHref(engagementId, key, roundId || undefined)}
            aria-current={key === activeTab ? 'page' : undefined}
            className={cn(
              'inline-flex h-[34px] items-center rounded-md px-3.5 text-[13px] font-semibold no-underline',
              key === activeTab ? 'bg-accent text-primary' : 'text-muted-foreground',
            )}
          >
            {t.engagementTabs[key]}
          </Link>
        ))}
      </nav>
    </div>
  );
}
