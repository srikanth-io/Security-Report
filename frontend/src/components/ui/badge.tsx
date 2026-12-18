import * as React from 'react';
import { cn } from '../../lib/utils';

// Badge (LC02, LC03): tinted, never solid. Text in the tone colour on a 13%
// tint of it, with a 6px dot (or a small icon) so meaning never rests on
// colour alone.
export type Tone = 'crit' | 'high' | 'med' | 'low' | 'ok' | 'pur' | 'neutral';

const toneClass: Record<Tone, string> = {
  crit: 'bg-sev-critical/13 text-sev-critical',
  high: 'bg-sev-high/13 text-sev-high',
  med: 'bg-sev-medium/13 text-sev-medium',
  low: 'bg-sev-low/13 text-sev-low',
  ok: 'bg-state-ok/13 text-state-ok',
  pur: 'bg-state-reopen/13 text-state-reopen',
  neutral: 'bg-muted text-foreground',
};

const dotClass: Record<Tone, string> = {
  crit: 'bg-sev-critical',
  high: 'bg-sev-high',
  med: 'bg-sev-medium',
  low: 'bg-sev-low',
  ok: 'bg-state-ok',
  pur: 'bg-state-reopen',
  neutral: 'bg-muted-foreground',
};

/** Text colour for a tone, for icons and inline status text outside a badge. */
export const toneText: Record<Tone, string> = {
  crit: 'text-sev-critical',
  high: 'text-sev-high',
  med: 'text-sev-medium',
  low: 'text-sev-low',
  ok: 'text-state-ok',
  pur: 'text-state-reopen',
  neutral: 'text-foreground',
};

export function Badge({
  tone = 'neutral',
  icon,
  dot = true,
  className,
  children,
}: {
  tone?: Tone;
  icon?: React.ReactNode;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-[9px] py-0.5 text-xs font-semibold leading-[1.6] [&_svg]:size-3',
        toneClass[tone],
        className,
      )}
    >
      {icon ?? (dot && <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', dotClass[tone])} />)}
      {children}
    </span>
  );
}
