import { Plus, Trash2 } from '../../components/icons';
import { ui } from '@security-report/content';
import type { RemediationItem } from '../../lib/types';
import { REMEDIATION_PRIORITIES } from '../../lib/types';
import { SectionCard } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Select } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';
import { Field } from '../../components/page';
import type { TabProps } from './types';

function priorityLabel(p: string): string {
  return (ui.finding.remediation.priorities as Record<string, string>)[p] ?? p;
}

/** Remediation tab (L13d): prioritised actions and the closure criterion. */
export function RemediationTab({ draft, set, locked, errors }: TabProps) {
  const t = ui.finding.remediation;
  const items = draft.remediation;

  function update(i: number, patch: Partial<RemediationItem>) {
    set({ remediation: items.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  }

  return (
    <>
      <SectionCard
        title={t.title}
        action={
          !locked && (
            <Button aria-label={t.add}
              variant="outline"
              size="icon-sm"
              onClick={() =>
                set({ remediation: [...items, { order: items.length + 1, priority: 'immediate', text: '' }] })
              }
            >
              <Plus aria-hidden="true" />
            </Button>
          )
        }
      >
        {items.length === 0 ? (
          <div className="text-[13px] text-muted-foreground">{t.empty}</div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3">
            {items.map((r, i) => {
              // The API also knows priorities this list does not offer; keep
              // one visible instead of silently showing another value.
              const options: string[] = (REMEDIATION_PRIORITIES as readonly string[]).includes(r.priority)
                ? [...REMEDIATION_PRIORITIES]
                : [r.priority, ...REMEDIATION_PRIORITIES];
              return (
                <div key={i} className="flex flex-wrap items-start gap-2.5">
                  <div className="w-[150px] shrink-0">
                    <Select
                      aria-label={t.priority(i + 1)}
                      value={r.priority}
                      disabled={locked}
                      onChange={(e) => update(i, { priority: e.target.value as RemediationItem['priority'] })}
                    >
                      {options.map((p) => (
                        <option key={p} value={p}>
                          {priorityLabel(p)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Textarea
                    rows={2}
                    className="w-auto min-w-0 flex-[1_1_260px] px-3 py-2"
                    aria-label={t.text(i + 1)}
                    placeholder={t.textPlaceholder}
                    disabled={locked}
                    value={r.text}
                    onChange={(e) => update(i, { text: e.target.value })}
                  />
                  {!locked && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t.delete(i + 1)}
                      label={ui.common.actions.delete}
                      onClick={() => set({ remediation: items.filter((_, j) => j !== i) })}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {errors.remediation && (
          <div role="alert" className="mt-2 text-xs text-sev-critical">
            {errors.remediation}
          </div>
        )}
      </SectionCard>

      {(!locked || !!draft.closureCriterion) && (
        <SectionCard title={t.closureTitle} description={t.closureHint}>
          <Field label={t.closureLabel} htmlFor="finding-closure">
            <Textarea
              id="finding-closure"
              rows={2}
              maxLength={400}
              disabled={locked}
              value={draft.closureCriterion}
              onChange={(e) => set({ closureCriterion: e.target.value })}
            />
          </Field>
        </SectionCard>
      )}
    </>
  );
}
