import { Plus, Trash2 } from '../../components/icons';
import { ui } from '@security-report/content';
import { SectionCard } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { ArrayEditor } from '../../components/array-editor';
import type { TabProps } from './types';

/** Details tab (L13a): description paragraphs and business impact points. */
export function DetailsTab({ draft, set, locked, errors }: TabProps) {
  const t = ui.finding.details;

  function setImpact(i: number, text: string) {
    const next = [...draft.impact];
    next[i] = text;
    set({ impact: next });
  }

  return (
    <>
      <SectionCard title={t.description} description={t.descriptionHint}>
        <ArrayEditor
          value={draft.description}
          onChange={(v) => set({ description: v })}
          disabled={locked}
          placeholder={t.descriptionPlaceholder}
          minRows={6}
        />
        {errors.description && (
          <div role="alert" className="mt-2 text-xs text-sev-critical">
            {errors.description}
          </div>
        )}
      </SectionCard>

      {/* An issued round with no impact points has nothing to show here. */}
      {(!locked || draft.impact.length > 0) && (
        <SectionCard
          title={t.impact}
          description={t.impactHint}
          action={
            !locked && (
              <Button aria-label={t.addPoint} variant="outline" size="icon-sm" onClick={() => set({ impact: [...draft.impact, ''] })}>
                <Plus aria-hidden="true" />
              </Button>
            )
          }
        >
          {draft.impact.length === 0 ? (
            <div className="text-[13px] text-muted-foreground">{t.impactEmpty}</div>
          ) : (
            <div className="flex min-w-0 flex-col gap-2">
              {draft.impact.map((point, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    aria-label={t.impactItem(i + 1)}
                    value={point}
                    disabled={locked}
                    placeholder={t.impactPlaceholder}
                    onChange={(e) => setImpact(i, e.target.value)}
                  />
                  {!locked && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t.deletePoint(i + 1)}
                      label={ui.common.actions.delete}
                      onClick={() => set({ impact: draft.impact.filter((_, j) => j !== i) })}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}
    </>
  );
}
