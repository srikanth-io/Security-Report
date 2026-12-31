import { Lock } from './icons';
import { ui } from '@security-report/content';
import { Badge } from './ui/badge';
import { statusLabel, statusTone, testResultTone } from '../lib/status';

// Status badge (LC03): dot + label. `reopened` marks a finding that was
// Closed in an earlier round and is live again.
export function StatusBadge({
  status,
  reopened,
  className,
}: {
  status: string;
  reopened?: boolean;
  className?: string;
}) {
  const key = reopened ? 'Reopened' : status;
  return (
    <Badge tone={statusTone[key] ?? 'neutral'} className={className}>
      {statusLabel(key)}
    </Badge>
  );
}

/** Round state: Draft, Issued, or the locked "Issued · read-only" marker. */
export function RoundBadge({ status, locked }: { status: 'draft' | 'issued'; locked?: boolean }) {
  if (status === 'draft') return <Badge tone="neutral">{ui.common.round.draft}</Badge>;
  if (locked) {
    return (
      <Badge tone="ok" icon={<Lock aria-hidden="true" />}>
        {ui.common.round.issuedReadOnly}
      </Badge>
    );
  }
  return <Badge tone="ok">{ui.common.round.issued}</Badge>;
}

/** Evidence tag: Before · v1.0 / After · R2. */
export function PhaseBadge({ phase, round }: { phase: 'before' | 'after'; round?: string }) {
  const p = ui.common.evidencePhase;
  const text = round ? p[phase](round) : phase === 'before' ? p.beforePlain : p.afterPlain;
  return <Badge tone={phase === 'before' ? 'med' : 'ok'}>{text}</Badge>;
}

/** Coverage test-case result. */
export function ResultBadge({ result }: { result: string }) {
  const label = (ui.common.testResult as Record<string, string>)[result] ?? result;
  return <Badge tone={testResultTone[result] ?? 'neutral'}>{label}</Badge>;
}
