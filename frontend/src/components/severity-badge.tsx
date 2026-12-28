import { Badge } from './ui/badge';
import { severityLabel, severityTone } from '../lib/status';

// Severity badge (LC02). `count` renders the dashboard variant: dot + number.
export function SeverityBadge({
  severity,
  count,
  className,
}: {
  severity: string;
  count?: number;
  className?: string;
}) {
  return (
    <Badge tone={count === 0 ? 'ok' : (severityTone[severity] ?? 'neutral')} className={className}>
      {count === undefined ? severityLabel(severity) : <span aria-label={`${severityLabel(severity)}: ${count}`}>{count}</span>}
    </Badge>
  );
}
