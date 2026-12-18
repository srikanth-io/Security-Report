import { cn } from '../lib/utils';

const bySeverity: Record<string, string> = {
  Critical: 'bg-sev-critical text-white',
  High: 'bg-sev-high text-white',
  Medium: 'bg-sev-medium text-black',
  Low: 'bg-sev-low text-black',
  Informational: 'bg-sev-info text-black',
};

export function SeverityBadge({ severity, className }: { severity: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        bySeverity[severity] ?? 'bg-muted text-muted-foreground',
        className,
      )}
    >
      {severity}
    </span>
  );
}
