import * as React from 'react';
import { CircleCheck, CircleX, Info, TriangleAlert } from '../icons';
import { cn } from '../../lib/utils';
import { RevealReserve } from './reveal-text';

// Alert (LC21): inline, inside the page, for states that stay until fixed.
// Never use a toast for these.
type Variant = 'info' | 'success' | 'warning' | 'caution' | 'error';

const styles: Record<Variant, string> = {
  info: 'bg-card text-foreground shadow-card',
  success: 'bg-muted text-state-ok',
  warning: 'bg-muted text-sev-medium',
  caution: 'bg-muted text-sev-high',
  error: 'bg-muted text-sev-critical',
};

// Icon sits in a small tinted chip so the alert reads at a glance.
const chips: Record<Variant, string> = {
  info: 'bg-muted text-foreground',
  success: 'bg-raised',
  warning: 'bg-raised',
  caution: 'bg-raised',
  error: 'bg-raised',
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
