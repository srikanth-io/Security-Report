import type { Severity } from '@vapt/shared';

export function formatDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function severityClass(s: Severity): string {
  switch (s) {
    case 'Critical': return 'sev-critical';
    case 'High': return 'sev-high';
    case 'Medium': return 'sev-medium';
    case 'Low': return 'sev-low';
    default: return 'sev-info';
  }
}

export function severityBarColor(s: Severity): string {
  switch (s) {
    case 'Critical': return 'var(--crit)';
    case 'High': return 'var(--high)';
    case 'Medium': return 'var(--med)';
    case 'Low': return 'var(--low)';
    default: return 'var(--info)';
  }
}

export function severityTintBg(s: Severity): string {
  switch (s) {
    case 'Critical': return '#FDE3E9';
    case 'High': return '#FCE3CF';
    case 'Medium': return '#FCF0C2';
    case 'Low': return '#DCEBFB';
    default: return '#EEF0F4';
  }
}

export function statusPillClass(status: string): string {
  switch (status) {
    case 'Confirmed':
    case 'Retest Required':
    case 'Potential':
      return 'st-confirmed';
    case 'Retest Failed':
      return 'st-failed';
    case 'Closed':
      return 'st-closed';
    default:
      return 'st-none';
  }
}
