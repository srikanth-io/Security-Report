import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { useToast } from '../providers/toast.provider';

type RoundWithNarrative = {
  id: string;
  status: 'draft' | 'issued';
  narrative: Narrative | null;
};

type Narrative = {
  executiveSummary: string;
  riskRating: string;
  riskPostureText: string;
  rootCauses: string;
  businessConsequences: string;
  strategicRecommendations: string;
  conclusion: string;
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

const RISK_RATINGS = ['Critical', 'High', 'Medium', 'Low', 'Informational'];

/**
 * Round narrative editor. Seven fields that drive the executive-summary and
 * conclusion sections of the printed report; the backend enforces them at
 * issue time (NARRATIVE_INCOMPLETE). Save is one PUT.
 */
export function NarrativeTab({ roundId, locked }: { roundId: string; locked: boolean }) {
  const qc = useQueryClient();
  const { push } = useToast();

  const q = useQuery({
    queryKey: ['round', roundId],
    queryFn: () => api.get<RoundWithNarrative>(`/rounds/${roundId}`),
  });

  const [draft, setDraft] = useState<Narrative>(EMPTY);

  useEffect(() => {
    if (q.data) setDraft(q.data.narrative ?? EMPTY);
  }, [q.data]);

  const save = useMutation({
    mutationFn: () => api.put(`/rounds/${roundId}/narrative`, draft),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['round', roundId] });
      push({ title: 'Narrative saved' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Save failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  function field<K extends keyof Narrative>(key: K, next: Narrative[K]) {
    setDraft((prev) => ({ ...prev, [key]: next }));
  }

  if (q.isLoading) return <p className="text-sm text-muted-foreground p-8">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <Button onClick={() => save.mutate()} disabled={locked || save.isPending}>
          <Save className="h-4 w-4 mr-2" />
          {save.isPending ? 'Saving…' : 'Save narrative'}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-lg">Executive summary & conclusion</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Executive summary</Label>
              <Textarea rows={6} disabled={locked} value={draft.executiveSummary} onChange={(e) => field('executiveSummary', e.target.value)} placeholder="One-paragraph headline for the decision-maker." />
            </div>
            <div className="space-y-2">
              <Label>Conclusion</Label>
              <Textarea rows={4} disabled={locked} value={draft.conclusion} onChange={(e) => field('conclusion', e.target.value)} placeholder="Closing paragraph that restates posture and next steps." />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">Risk posture</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Risk rating</Label>
              <Select disabled={locked} value={draft.riskRating} onChange={(e) => field('riskRating', e.target.value)}>
                {RISK_RATINGS.map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
              <p className="text-xs text-muted-foreground">
                Suggested from the highest live severity. Override with the narrative below.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Risk posture narrative</Label>
              <Textarea rows={5} disabled={locked} value={draft.riskPostureText} onChange={(e) => field('riskPostureText', e.target.value)} placeholder="Justify the rating; call out the drivers." />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-lg">Analysis</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label>Root causes</Label>
            <Textarea rows={6} disabled={locked} value={draft.rootCauses} onChange={(e) => field('rootCauses', e.target.value)} placeholder="Why these findings cluster — missing controls, legacy design, process gaps." />
          </div>
          <div className="space-y-2">
            <Label>Business consequences</Label>
            <Textarea rows={6} disabled={locked} value={draft.businessConsequences} onChange={(e) => field('businessConsequences', e.target.value)} placeholder="Financial, regulatory, reputational outcomes if left unfixed." />
          </div>
          <div className="space-y-2">
            <Label>Strategic recommendations</Label>
            <Textarea rows={6} disabled={locked} value={draft.strategicRecommendations} onChange={(e) => field('strategicRecommendations', e.target.value)} placeholder="Program-level actions (training, control baselines, SSDLC changes)." />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
