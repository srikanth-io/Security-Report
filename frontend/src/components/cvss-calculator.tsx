import { Pencil } from './icons';
import { useEffect, useId, useState } from 'react';
import { formatVector, parseVector, scoreVector, severityFromScore, type CvssMetrics } from '@security-report/shared';
import { ui } from '@security-report/content';
import { cn } from '../lib/utils';
import { RevealText } from './ui/reveal-text';
import { SectionCard } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { SeverityBadge } from './severity-badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group';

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
              <ToggleGroup
                type="single"
                value={metrics[key] ?? ''}
                onValueChange={(v) => {
                  if (v && !disabled) pick(key, v as never);
                }}
                aria-labelledby={`${vectorId}-${key}`}
                className="flex flex-1 gap-0.5 p-0.5"
              >
                {values.map((v) => (
                  <ToggleGroupItem
                      key={v}
                      value={v}
                      aria-label={names[v]}
                      data-reveal=""
                      disabled={disabled}
                      // Width = content + an equal share of the room, so the letter being
                      // hovered widens smoothly with its full name and the others make room.
                      className="group/rv h-7 min-w-7 flex-[1_1_auto] rounded-sm px-1.5 text-xs data-[rv-open]:shrink-0 font-medium text-foreground data-[state=on]:bg-transparent data-[state=on]:font-semibold data-[state=on]:text-foreground data-[state=on]:shadow-none"
                    >
                      {v}
                      <RevealText textClassName="pl-1 font-normal">{names[v]}</RevealText>
                    </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          );
        })}

        <Collapsible open={editing} onOpenChange={setEditing} className="flex flex-col gap-2 pt-1">
          <div className="flex items-center justify-between gap-3">
            {parsed ? (
              <div className="min-w-0 break-all font-mono text-xs text-muted-foreground">{value}</div>
            ) : (
              <div role={error ? 'alert' : undefined} className={cn('text-xs', error ? 'text-sev-critical' : 'text-muted-foreground')}>
                {error ?? t.incomplete}
              </div>
            )}
            {!disabled && (
              <CollapsibleTrigger asChild>
                <Button aria-label={editing ? t.hideVector : t.editVector} variant="outline" size="icon-sm" className="shrink-0">
                  <Pencil aria-hidden="true" />
                </Button>
              </CollapsibleTrigger>
            )}
          </div>
          <CollapsibleContent className="flex flex-col gap-2">
            {editing && !disabled && (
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
          </CollapsibleContent>
        </Collapsible>
      </div>
    </SectionCard>
  );
}
