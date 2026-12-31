import * as React from 'react';
import { cn } from '../../lib/utils';

// Badge (LC02, LC03): severity in the palette's own colours, strongest for
// Critical (tone-* in globals.css). The name is always written out, so meaning never rests on
// the colour.
export type Tone = 'crit' | 'high' | 'med' | 'low' | 'ok' | 'pur' | 'neutral';

const toneClass: Record<Tone, string> = {
  crit: 'tone-crit',
  high: 'tone-high',
  med: 'tone-med',
  low: 'tone-low',
  ok: 'tone-ok',
  pur: 'tone-pur underline decoration-dotted underline-offset-2',
  neutral: 'bg-input text-foreground',
};

const dotClass: Record<Tone, string> = {
  crit: 'bg-current',
  high: 'bg-current',
  med: 'bg-current',
  low: 'bg-current',
  ok: 'bg-current',
  pur: 'bg-current',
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
