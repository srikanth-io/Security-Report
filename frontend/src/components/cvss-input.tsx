import { useId, useMemo } from 'react';
import { isValidVector, scoreVector, severityFromScore } from '@security-report/shared';
import { ui } from '@security-report/content';
import { Input } from './ui/input';
import { Field } from './page';
import { SeverityBadge } from './severity-badge';

// Live CVSS v3.1 preview for a typed vector. The score and severity are
// always derived from the vector (§7): editing the vector updates the badge;
// the score is never typed and the server recomputes it on save.
export function CvssInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const t = ui.finding.cvss;
  const { score, severity, valid } = useMemo(() => {
    if (!isValidVector(value)) return { score: 0, severity: 'Informational', valid: false };
    const s = scoreVector(value);
    return { score: s, severity: severityFromScore(s), valid: true };
  }, [value]);

  return (
    <Field label={t.vectorLabel} htmlFor={id} error={!valid && value ? t.invalid : undefined}>
      <Input
        id={id}
        mono
        value={value}
        onChange={(e) => onChange(e.target.value.trim())}
        placeholder={t.vectorPlaceholder}
        disabled={disabled}
        spellCheck={false}
        aria-invalid={!valid && !!value}
      />
      {valid && (
        <div className="flex items-center gap-3">
          <span className="font-display text-lg font-bold" aria-label={t.scoreLabel(score.toFixed(1))}>
            {score.toFixed(1)}
          </span>
          <SeverityBadge severity={severity} />
        </div>
      )}
    </Field>
  );
}
