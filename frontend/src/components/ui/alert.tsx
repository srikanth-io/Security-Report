import * as React from 'react';
import { CircleCheck, CircleX, Info, TriangleAlert } from 'lucide-react';
import { cn } from '../../lib/utils';

// Alert (LC21): inline, inside the page, for states that stay until fixed.
// Never use a toast for these.
type Variant = 'info' | 'success' | 'warning' | 'caution' | 'error';

const styles: Record<Variant, string> = {
  info: 'bg-muted text-foreground',
  success: 'bg-[color-mix(in_srgb,rgb(var(--c-ok))_10%,rgb(var(--card)))] text-state-ok',
  warning: 'bg-[color-mix(in_srgb,rgb(var(--c-med))_10%,rgb(var(--card)))] text-sev-medium',
  caution: 'bg-[color-mix(in_srgb,rgb(var(--c-high))_10%,rgb(var(--card)))] text-sev-high',
  error: 'bg-[color-mix(in_srgb,rgb(var(--c-crit))_10%,rgb(var(--card)))] text-sev-critical',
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
  className,
}: {
  variant?: Variant;
  title: React.ReactNode;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  const Icon = icons[variant];
  return (
    <div role="alert" className={cn('flex gap-3 rounded-xl px-4 py-3.5', styles[variant], className)}>
      <span className="mt-px shrink-0 [&_svg]:size-[18px]">{icon ?? <Icon />}</span>
      <div className="min-w-0">
        <div className="text-sm font-semibold">{title}</div>
        {children && <div className="text-[13px] text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}
