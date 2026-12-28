import * as React from 'react';
import { CircleCheck, CircleX, TriangleAlert } from '../icons';
import { cn } from '../../lib/utils';
import { RevealReserve } from '../ui/reveal-text';

// Check row (LC37): one pre-issue check — coloured mark, what it found, a
// short detail line and an optional action that takes the tester to the fix.
export type CheckKind = 'blocking' | 'warning' | 'passed';

const tone: Record<CheckKind, string> = {
  blocking: 'text-sev-critical',
  warning: 'text-sev-medium',
  passed: 'text-state-ok',
};

const icon: Record<CheckKind, React.ComponentType<{ className?: string }>> = {
  blocking: CircleX,
  warning: TriangleAlert,
  passed: CircleCheck,
};

export function CheckRow({
  kind,
  title,
  detail,
  action,
}: {
  kind: CheckKind;
  title: React.ReactNode;
  detail?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const Icon = icon[kind];
  return (
    <li className="flex items-start gap-2.5 border-b border-border py-2.5 last:border-b-0">
      <span className={cn('mt-0.5 shrink-0', tone[kind])}>
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>
      {/* The action floats right: the detail uses the full width below it. */}
      <div className="flow-root min-w-0 flex-1">
        {action && <RevealReserve className="float-right mb-1 ml-3 gap-2">{action}</RevealReserve>}
        <div className="text-sm font-medium">{title}</div>
        {detail && <div className="text-[13px] text-muted-foreground">{detail}</div>}
      </div>
    </li>
  );
}
