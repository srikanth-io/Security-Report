import { useMemo } from 'react';
import { scoreVector, severityFromScore } from '@vapt/shared';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { SeverityBadge } from './severity-badge';

// Live CVSS v3.1 preview. The score and severity are always derived from
// the vector (§7): editing the vector updates the badge; the score field
// is read-only on screen and the server recomputes on save.
export function CvssInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const { score, severity, valid } = useMemo(() => {
    try {
      const s = scoreVector(value);
      return { score: s, severity: severityFromScore(s), valid: true };
    } catch {
      return { score: 0, severity: 'Informational', valid: false };
    }
  }, [value]);

  return (
    <div className="space-y-2">
      <Label htmlFor="cvss-vector">CVSS v3.1 vector</Label>
      <Input
        id="cvss-vector"
        value={value}
        onChange={(e) => onChange(e.target.value.trim())}
        placeholder="CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N"
        className="font-mono text-xs"
        disabled={disabled}
        spellCheck={false}
      />
      <div className="flex items-center justify-between">
        <SeverityBadge severity={valid ? severity : 'Informational'} />
        <div className="text-xs font-mono text-muted-foreground">
          {valid ? score.toFixed(1) : <span className="text-destructive">invalid vector</span>}
        </div>
      </div>
    </div>
  );
}
