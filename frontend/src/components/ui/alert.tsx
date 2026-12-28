import * as React from 'react';
import { CircleCheck, CircleX, Info, TriangleAlert } from '../icons';
import { cn } from '../../lib/utils';
import { RevealReserve } from './reveal-text';

// Alert (LC21): inline, inside the page, for states that stay until fixed.
// Never use a toast for these.
type Variant = 'info' | 'success' | 'warning' | 'caution' | 'error';

const styles: Record<Variant, string> = {
  info: 'border border-[color:var(--card-border)] bg-card text-foreground shadow-card',
  success: 'bg-[color-mix(in_srgb,rgb(var(--c-ok))_10%,rgb(var(--card)))] text-state-ok',
  warning: 'bg-[color-mix(in_srgb,rgb(var(--c-med))_10%,rgb(var(--card)))] text-sev-medium',
  caution: 'bg-[color-mix(in_srgb,rgb(var(--c-high))_10%,rgb(var(--card)))] text-sev-high',
  error: 'bg-[color-mix(in_srgb,rgb(var(--c-crit))_10%,rgb(var(--card)))] text-sev-critical',
};

// Icon sits in a small tinted chip so the alert reads at a glance.
const chips: Record<Variant, string> = {
  info: 'bg-muted text-foreground',
  success: 'bg-state-ok/13',
  warning: 'bg-sev-medium/13',
  caution: 'bg-sev-high/13',
  error: 'bg-sev-critical/13',
};

const icons: Record<Variant, React.ComponentType<{ className?: string }>> = {
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  caution: TriangleAlert,
  error: CircleX,
};

export function Alert({
  variant = 'info',
  title,
  children,
  icon,
  action,
  className,
}: {
  variant?: Variant;
  title: React.ReactNode;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  /** Button at the right end. */
  action?: React.ReactNode;
  className?: string;
}) {
  const Icon = icons[variant];
  return (
    <div role="alert" className={cn('flex items-start gap-3 rounded-xl p-3', styles[variant], className)}>
      <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4', chips[variant])}>{icon ?? <Icon />}</span>
      {/* The action floats right: the text uses the full width below it. */}
      <div className="flow-root min-w-0 flex-1 self-center">
        {action && <RevealReserve className="float-right mb-1 ml-3 gap-2">{action}</RevealReserve>}
        <div className="text-sm font-semibold">{title}</div>
        {children && <div className="text-[13px] text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}
