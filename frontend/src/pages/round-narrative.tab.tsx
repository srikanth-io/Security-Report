import { useKeptDraft } from '../lib/kept-draft';
import { Check, Copy } from '../components/icons';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Round } from '../lib/types';
import { isLive, SEVERITY_ORDER } from '../lib/status';
import { SectionCard } from '../components/ui/card';
import { Alert } from '../components/ui/alert';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { ErrorState, Field, LockedBanner } from '../components/page';
import { PageLoader } from '../components/math-loader';
import { CountTokenMenu, CountTokenPreview } from '../components/finding/count-tokens';
import { SectionNav } from '../components/finding/section-nav';
import { formatTime } from '../components/finding/format';
import { useToast } from '../providers/toast.provider';

type Narrative = {
  executiveSummary: string;
  riskRating: string;
  riskPostureText: string;
  rootCauses: string;
  businessConsequences: string;
  strategicRecommendations: string;
  conclusion: string;
};

type RoundWithNarrative = {
  id: string;
  seq: number;
  label: string;
  status: 'draft' | 'issued';
  narrative: Partial<Narrative> | null;
  engagement?: { id: string; title: string };
};

const EMPTY: Narrative = {
  executiveSummary: '',
  riskRating: 'High',
  riskPostureText: '',
  rootCauses: '',
  businessConsequences: '',
  strategicRecommendations: '',
  conclusion: '',
};

const RISK_RATINGS = ['Critical', 'High', 'Medium', 'Low', 'Informational'] as const;

// The text sections, in the order they print. The rating lives beside them
// in the risk posture card.
const SECTIONS = [
  'executiveSummary',
  'riskPostureText',
  'rootCauses',
  'businessConsequences',
  'strategicRecommendations',
  'conclusion',
] as const;
const MAX_TEXT = 4000;
type SectionKey = (typeof SECTIONS)[number];

function fill(n: Partial<Narrative> | null | undefined): Narrative {
  const out = { ...EMPTY };
  if (!n) return out;
  for (const k of Object.keys(EMPTY) as Array<keyof Narrative>) {
    const v = n[k];
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

function ratingLabel(r: string): string {
  return (ui.common.severityFull as Record<string, string>)[r] ?? r;
}

/**
 * Round narrative editor (L15). Seven fields that drive the executive
 * summary and conclusion sections of the printed report; the backend
 * enforces them at issue time (NARRATIVE_INCOMPLETE). Save is one PUT.
 */
export function NarrativeTab({ roundId, locked }: { roundId: string; locked: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const t = ui.finding.narrative;

  const q = useQuery({
    queryKey: ['round', roundId],
    queryFn: () => api.get<RoundWithNarrative>(`/rounds/getRound/${roundId}`),
  });

  // Live severities of this round, for the suggested rating.
  const snaps = useQuery({
    queryKey: ['snapshots', roundId],
    queryFn: () => api.get<Array<{ findingId: string; status: string; severity: string }>>(`/rounds/${roundId}/listSnapshots`),
  });

  // The round before this one, for "Copy from".
  const engagementId = q.data?.engagement?.id;
  const rounds = useQuery({
    queryKey: ['rounds', engagementId],
    queryFn: () => api.get<Round[]>(`/engagements/${engagementId}/listRounds`),
    enabled: !!engagementId && !locked,
  });
  const currentSeq = q.data?.seq;
  const previous =
    currentSeq === undefined
      ? undefined
      : (rounds.data ?? [])
          .filter((r) => r.seq < currentSeq)
          .sort((a, b) => b.seq - a.seq)[0];
  const previousQ = useQuery({
    queryKey: ['round', previous?.id],
    queryFn: () => api.get<RoundWithNarrative>(`/rounds/getRound/${previous!.id}`),
    enabled: !!previous,
  });

  const [draft, setDraft] = useState<Narrative>(EMPTY);
  const [active, setActive] = useState<SectionKey>('executiveSummary');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [confirmCopy, setConfirmCopy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  /** Where the caret goes once the count menu has closed. */
  const caret = useRef<number | null>(null);

  // Fill the draft once per round. A background refetch must not replace
  // text that is being typed.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!q.data || loadedFor.current === roundId) return;
    loadedFor.current = roundId;
    setDraft(fill(q.data.narrative));
    setSavedAt(null);
    setActive('executiveSummary');
  }, [q.data, roundId]);

  const kept = useKeptDraft({ key: `narrative:${roundId}`, ready: !!q.data && !locked, value: draft, restore: setDraft });

  const save = useMutation({
    mutationFn: () => api.put(`/rounds/${roundId}/updateNarrative`, draft).then(() => kept.saved(draft)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['round', roundId] });
      setSavedAt(new Date());
      toast.success(t.toast.saved);
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      toast.error(t.toast.saveFailed, codeToText(code, ui.common.state.genericError));
    },
  });

  function field<K extends keyof Narrative>(key: K, next: Narrative[K]) {
    setDraft((prev) => ({ ...prev, [key]: next }));
  }

  if (q.isLoading) return <PageLoader label={t.loading} />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;

  const section = t.sections[active];
  const previousText = fill(previousQ.data?.narrative)[active];
  const canCopy = !locked && !!previous && previousText.trim().length > 0;

  const live = (snaps.data ?? []).filter((s) => isLive(s.status));
  const suggested = SEVERITY_ORDER.find((sev) => live.some((s) => s.severity === sev));
  const overridden = !!suggested && draft.riskRating !== suggested;
  const ratingOptions: string[] = (RISK_RATINGS as readonly string[]).includes(draft.riskRating)
    ? [...RISK_RATINGS]
    : [draft.riskRating, ...RISK_RATINGS];

  function insertToken(token: string) {
    const el = textRef.current;
    const text = draft[active];
    const from = el?.selectionStart ?? text.length;
    const to = el?.selectionEnd ?? from;
    const next = text.slice(0, from) + token + text.slice(to);
    if (next.length > MAX_TEXT) return;
    field(active, next);
    caret.current = from + token.length;
  }

  function backToText() {
    if (caret.current === null) return;
    textRef.current?.focus();
    textRef.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }

  function copyFromPrevious() {
    field(active, previousText);
    setConfirmCopy(false);
  }

  return (
    <div className="flex flex-col gap-[var(--section-gap)]">
      {locked && <LockedBanner>{t.lockedBanner}</LockedBanner>}

      <div className="flex flex-wrap items-start gap-[var(--section-gap)]">
        <div className="w-full min-w-[200px] sm:w-auto sm:flex-[0_1_240px]">
          <SectionNav
            label={t.nav}
            doneLabel={t.filled}
            missingLabel={t.missing}
            active={active}
            onSelect={setActive}
            items={SECTIONS.map((key) => ({
              key,
              label: t.sections[key].label,
              done: draft[key].trim().length > 0,
            }))}
          />
        </div>

        <div className="min-w-0 flex-[3_1_520px]">
          <SectionCard
            title={section.label}
            description={section.hint}
            action={
              !locked && (
                <div className="flex flex-wrap items-center gap-3">
                  {savedAt && <span className="text-xs text-muted-foreground">{t.saved(formatTime(savedAt))}</span>}
                  <CountTokenMenu roundId={roundId} onInsert={insertToken} onClosed={backToText} />
                  {canCopy && previous && (
                    <Button aria-label={t.copyFrom(previous.label)}
                      variant="outline"
                      size="icon-sm"
                      onClick={() => (draft[active].trim() ? setConfirmCopy(true) : copyFromPrevious())}
                    >
                      <Copy aria-hidden="true" />
                    </Button>
                  )}
                  <Button size="icon-sm" aria-label={t.save} loading={save.isPending} onClick={() => save.mutate()}>
                    <Check aria-hidden="true" />
                  </Button>
                </div>
              )
            }
          >
            <Textarea
              key={active}
              ref={textRef}
              aria-label={section.label}
              rows={14}
              maxLength={MAX_TEXT}
              className="min-h-[300px] leading-[1.7]"
              disabled={locked}
              placeholder={locked ? undefined : section.placeholder}
              value={draft[active]}
              onChange={(e) => field(active, e.target.value)}
            />
            <CountTokenPreview roundId={roundId} text={draft[active]} />
          </SectionCard>
        </div>

        <div className="min-w-0 flex-[1_1_240px]">
          <SectionCard title={t.risk.title}>
            <div className="flex min-w-0 flex-col gap-2.5">
              <Field label={t.risk.rating} htmlFor="narrative-risk-rating">
                <Select
                  id="narrative-risk-rating"
                  disabled={locked}
                  value={draft.riskRating}
                  onChange={(e) => field('riskRating', e.target.value)}
                >
                  {ratingOptions.map((r) => (
                    <option key={r} value={r}>
                      {ratingLabel(r)}
                    </option>
                  ))}
                </Select>
              </Field>
              {snaps.data && (
                <span className="text-xs text-muted-foreground">
                  {suggested ? t.risk.suggested(ratingLabel(suggested)) : t.risk.noLive}
                </span>
              )}
              {overridden && !locked && (
                <Alert variant="warning" title={t.risk.overriddenTitle}>
                  {t.risk.overriddenBody}
                </Alert>
              )}
            </div>
          </SectionCard>
        </div>
      </div>

      <ConfirmDialog
        open={confirmCopy}
        onOpenChange={setConfirmCopy}
        title={previous ? t.copyConfirmTitle(previous.label) : ''}
        description={t.copyConfirmBody}
        confirmLabel={t.copyConfirm}
        cancelLabel={ui.common.actions.cancel}
        onConfirm={copyFromPrevious}
      />
    </div>
  );
}
