import { Plus, Trash2 } from '../../components/icons';
import { ui } from '@security-report/content';
import type { EvidenceRow, Step } from '../../lib/types';
import { SectionCard } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { Field, FieldGrid } from '../../components/page';
import { EvidenceTile } from '../../components/evidence-tile';
import { FileDrop } from '../../components/file-drop';
import type { TabProps } from './types';
import { EVIDENCE_ACCEPT } from './use-evidence';

/**
 * Steps tab (L13): numbered steps with an optional command, expected and
 * actual result, then a compact strip of this round's evidence.
 */
export function StepsTab({
  draft,
  set,
  locked,
  errors,
  roundLabel,
  evidence,
  uploadingName,
  onUpload,
  onOpenEvidence,
}: TabProps & {
  roundLabel: string;
  evidence: EvidenceRow[];
  uploadingName: string | null;
  onUpload: (files: File[]) => void;
  onOpenEvidence: () => void;
}) {
  const t = ui.finding.steps;
  const steps = draft.steps;

  function update(i: number, patch: Partial<Step>) {
    set({ steps: steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  }

  const showResults = !locked || !!draft.expectedResult || !!draft.actualResult;

  return (
    <>
      <SectionCard
        title={t.title}
        description={t.hint}
        action={
          !locked && (
            <Button aria-label={t.add}
              variant="outline"
              size="icon-sm"
              onClick={() => set({ steps: [...steps, { order: steps.length + 1, text: '', command: '' }] })}
            >
              <Plus aria-hidden="true" />
            </Button>
          )
        }
      >
        {steps.length === 0 ? (
          <div className="text-[13px] text-muted-foreground">{t.empty}</div>
        ) : (
          <ol className="m-0 flex min-w-0 list-none flex-col gap-3.5 p-0">
            {steps.map((s, i) => (
              <li key={i} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full chip text-xs font-semibold"
                >
                  {i + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Textarea
                    rows={1}
                    className="min-h-10 py-2.5 [field-sizing:content]"
                    aria-label={t.text(i + 1)}
                    placeholder={t.textPlaceholder}
                    disabled={locked}
                    value={s.text}
                    onChange={(e) => update(i, { text: e.target.value })}
                  />
                  {/* A step with no command prints as text only: nothing to show when locked. */}
                  {(!locked || !!s.command) && (
                    <Input
                      mono
                      aria-label={t.command(i + 1)}
                      placeholder={t.commandPlaceholder}
                      disabled={locked}
                      spellCheck={false}
                      value={s.command ?? ''}
                      onChange={(e) => update(i, { command: e.target.value })}
                    />
                  )}
                </div>
                {!locked && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.delete(i + 1)}
                      label={ui.common.actions.delete}
                    onClick={() => set({ steps: steps.filter((_, j) => j !== i) })}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ol>
        )}
        {errors.steps && (
          <div role="alert" className="mt-2 text-xs text-sev-critical">
            {errors.steps}
          </div>
        )}

        {showResults && (
          <FieldGrid className="mt-4">
            <Field label={t.expected} htmlFor="finding-expected">
              <Textarea
                id="finding-expected"
                rows={2}
                disabled={locked}
                value={draft.expectedResult}
                onChange={(e) => set({ expectedResult: e.target.value })}
              />
            </Field>
            <Field label={t.actual(roundLabel)} htmlFor="finding-actual">
              <Textarea
                id="finding-actual"
                rows={2}
                disabled={locked}
                value={draft.actualResult}
                onChange={(e) => set({ actualResult: e.target.value })}
              />
            </Field>
          </FieldGrid>
        )}
      </SectionCard>

      {(!locked || evidence.length > 0) && (
        <SectionCard title={t.evidenceTitle} description={t.evidenceHint}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
            {evidence.map((e) => (
              <EvidenceTile key={e.id} compact evidence={e} roundLabel={roundLabel} onView={onOpenEvidence} />
            ))}
            {!locked && (
              <FileDrop
                size="sm"
                paste={false}
                accept={EVIDENCE_ACCEPT}
                uploadingName={uploadingName}
                onFiles={onUpload}
              />
            )}
          </div>
        </SectionCard>
      )}
    </>
  );
}
