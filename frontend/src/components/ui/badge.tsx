import * as React from 'react';
import { cn } from '../../lib/utils';

// Badge (LC02, LC03), monochrome: the stronger the fill, the more it matters.
// Critical is solid ink, then two greys, then an outline; good states are quiet.
// The name is always written out, so meaning never rests on the shade.
export type Tone = 'crit' | 'high' | 'med' | 'low' | 'ok' | 'pur' | 'neutral';

const toneClass: Record<Tone, string> = {
  crit: 'bg-foreground text-card',
  high: 'bg-foreground/[0.22] text-foreground',
  med: 'bg-foreground/[0.11] text-foreground',
  low: 'text-foreground shadow-[inset_0_0_0_1px_rgb(var(--bd2))]',
  ok: 'bg-foreground/[0.06] text-muted-foreground',
  pur: 'bg-foreground/[0.11] text-foreground underline decoration-dotted underline-offset-2',
  neutral: 'bg-muted text-foreground',
};

const dotClass: Record<Tone, string> = {
  crit: 'bg-card',
  high: 'bg-foreground',
  med: 'bg-foreground/60',
  low: 'shadow-[inset_0_0_0_1.5px_rgb(var(--mfg))]',
  ok: 'bg-foreground/35',
  pur: 'bg-foreground',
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
