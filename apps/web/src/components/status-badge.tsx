import { cn } from '../lib/utils';

const byStatus: Record<string, string> = {
  Potential: 'bg-muted text-foreground',
  Confirmed: 'bg-sev-critical/10 text-sev-critical',
  'Not Confirmed': 'bg-muted text-foreground',
  'Retest Required': 'bg-sev-medium/15 text-foreground',
  'Retest Failed': 'bg-sev-high/15 text-sev-high',
  Closed: 'bg-st-closed/10 text-st-closed',
  'False Positive': 'bg-muted text-muted-foreground',
  Informational: 'bg-sev-info/20 text-foreground',
  'Risk Accepted': 'bg-st-reopened/15 text-st-reopened',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', byStatus[status] ?? 'bg-muted text-foreground', className)}>
      {status}
    </span>
  );
}
