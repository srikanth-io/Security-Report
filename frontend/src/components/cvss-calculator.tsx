import { useEffect, useId, useState } from 'react';
import { formatVector, parseVector, scoreVector, severityFromScore, type CvssMetrics } from '@vapt/shared';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';
import { SectionCard } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { SeverityBadge } from './severity-badge';

// CVSS calculator (LC34): one segmented row per CVSS 3.1 base metric. The
// vector is the only input; score and severity are derived from it on every
// change and are never typed (§7).
type MetricKey = keyof CvssMetrics;

const METRICS: Array<{ key: MetricKey; values: string[] }> = [
  { key: 'AV', values: ['N', 'A', 'L', 'P'] },
  { key: 'AC', values: ['L', 'H'] },
  { key: 'PR', values: ['N', 'L', 'H'] },
  { key: 'UI', values: ['N', 'R'] },
  { key: 'S', values: ['U', 'C'] },
  { key: 'C', values: ['N', 'L', 'H'] },
  { key: 'I', values: ['N', 'L', 'H'] },
  { key: 'A', values: ['N', 'L', 'H'] },
];

type Partial8 = Partial<Record<MetricKey, string>>;

function isComplete(m: Partial8): boolean {
  return METRICS.every(({ key }) => !!m[key]);
}

export function CvssCalculator({
  value,
  onChange,
  disabled,
  error,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const t = ui.finding.cvss;
  const vectorId = useId();
  const parsed = parseVector(value);

  // Picks made while the vector is still incomplete (a new finding, or a
  // vector that failed to parse). Once all eight are set the vector is
  // written and `value` becomes the single source again.
  const [partial, setPartial] = useState<Partial8>({});
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  const metrics: Partial8 = parsed ? { ...parsed } : partial;
  const score = parsed ? scoreVector(parsed) : null;

  function pick(key: MetricKey, v: string) {
    const next = { ...metrics, [key]: v };
    if (isComplete(next)) {
      setPartial({});
      onChange(formatVector(next as unknown as CvssMetrics));
    } else {
      setPartial(next);
    }
  }

  function typed(next: string) {
    const trimmed = next.trim();
    setText(trimmed);
    // Only a well-formed vector is passed up, so a half-typed string never
    // replaces a valid one.
    if (parseVector(trimmed)) onChange(trimmed);
  }

  const textInvalid = editing && text !== '' && !parseVector(text);

  return (
    <SectionCard
      title={t.title}
      action={
        score !== null && (
          <div className="flex items-center gap-3">
            <span className="font-display text-2xl font-bold" aria-label={t.scoreLabel(score.toFixed(1))}>
              {score.toFixed(1)}
            </span>
            <SeverityBadge severity={severityFromScore(score)} />
          </div>
        )
      }
    >
      <div className="flex min-w-0 flex-col gap-2">
        {METRICS.map(({ key, values }) => {
          const names = t.values[key] as Record<string, string>;
          return (
            <div key={key} className="flex items-center gap-2">
              <span id={`${vectorId}-${key}`} className="w-24 shrink-0 text-xs text-muted-foreground">
                {t.metrics[key]}
              </span>
              <div
                role="radiogroup"
                aria-labelledby={`${vectorId}-${key}`}
                className="flex flex-1 gap-0.5 rounded-lg bg-muted p-0.5"
              >
                {values.map((v) => {
                  const active = metrics[key] === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={names[v]}
                      title={names[v]}
                      disabled={disabled}
                      onClick={() => pick(key, v)}
                      className={cn(
                        'h-7 flex-1 rounded-sm text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed',
                        active ? 'bg-primary text-primary-foreground' : 'bg-transparent text-foreground',
                        disabled && !active && 'opacity-60',
                      )}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {parsed ? (
          <div className="break-all font-mono text-xs text-muted-foreground">{value}</div>
        ) : (
          <div role={error ? 'alert' : undefined} className={cn('text-xs', error ? 'text-sev-critical' : 'text-muted-foreground')}>
            {error ?? t.incomplete}
          </div>
        )}

        {!disabled && (
          <div className="flex flex-col gap-2 pt-2">
            <div>
              <Button variant="outline" size="sm" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
                {editing ? t.hideVector : t.editVector}
              </Button>
            </div>
            {editing && (
              <>
                <Input
                  mono
                  aria-label={t.vectorLabel}
                  value={text}
                  onChange={(e) => typed(e.target.value)}
                  placeholder={t.vectorPlaceholder}
                  spellCheck={false}
                  aria-invalid={textInvalid}
                />
                {textInvalid && (
                  <div role="alert" className="text-xs text-sev-critical">
                    {t.invalid}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  );
}
