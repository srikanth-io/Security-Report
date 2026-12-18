import { useState, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { codeToText, cn } from '../lib/utils';
import type { Client } from '../lib/types';
import { APPROACHES, CLASSIFICATIONS, ENVIRONMENTS, FRAMEWORK_OPTIONS } from '../lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { useToast } from '../providers/toast.provider';

/**
 * Three-step wizard per CLAUDE.md §10 #4:
 *   1. Client & target
 *   2. Frameworks
 *   3. Review
 *
 * The form is one local object; each step shows/validates its subset. We
 * only POST /engagements on the final step's Submit so a half-filled wizard
 * leaves no DB rows.
 */
export function NewEngagementPage() {
  const [params] = useSearchParams();
  const { push } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const clients = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.get<Client[]>('/clients'),
  });

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [clientId, setClientId] = useState<string>(params.get('clientId') ?? '');
  const [title, setTitle] = useState('');
  const [clientReference, setClientReference] = useState('');
  const [targetName, setTargetName] = useState('');
  const [platformOperator, setPlatformOperator] = useState('');
  const [preparedBy, setPreparedBy] = useState('');
  const [environment, setEnvironment] = useState<string>('staging');
  const [approach, setApproach] = useState<string>('grey-box');
  const [classification, setClassification] = useState<string>('Confidential');
  const [frameworks, setFrameworks] = useState<string[]>(['OWASP Top 10:2025', 'PTES']);
  const [windowStart, setWindowStart] = useState('');
  const [windowEnd, setWindowEnd] = useState('');

  const selectedClient = useMemo(
    () => clients.data?.find((c) => c.id === clientId),
    [clients.data, clientId],
  );

  const step1Valid = !!clientId && title.trim().length >= 3 && targetName.trim().length >= 3
    && platformOperator.trim().length >= 2 && preparedBy.trim().length >= 2;
  const step2Valid = frameworks.length > 0;
  const step3Valid = !!windowStart && !!windowEnd && windowStart <= windowEnd;

  const m = useMutation({
    mutationFn: async () => api.post<{ id: string }>('/engagements', {
      clientId, title,
      clientReference: clientReference || undefined,
      platformOperator, preparedBy, targetName, environment, approach,
      frameworks, classification, windowStart, windowEnd,
    }),
    onSuccess: (eng) => {
      qc.invalidateQueries({ queryKey: ['engagements'] });
      push({ title: 'Engagement created', description: title });
      navigate(`/engagements/${eng.id}`);
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Couldn’t create engagement', description: codeToText(code), variant: 'destructive' });
    },
  });

  return (
    <div className="p-8 space-y-6 max-w-3xl">
      <header>
        <Link to="/engagements" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft className="h-3 w-3" /> Engagements
        </Link>
        <h1 className="font-display text-3xl font-semibold mt-1">New engagement</h1>
      </header>

      <Stepper step={step} />

      {step === 1 && (
        <Card>
          <CardHeader><CardTitle className="text-xl">Client & target</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Client</Label>
              <Select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">Select a client…</option>
                {clients.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.shortCode})
                  </option>
                ))}
              </Select>
              {clients.data?.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No clients yet — <Link to="/clients" className="text-primary hover:underline">add one</Link> first.
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Engagement title">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Customer Portal VAPT" />
              </Field>
              <Field label="Client reference (optional)">
                <Input value={clientReference} onChange={(e) => setClientReference(e.target.value)} placeholder="ACME-2026-Q4" />
              </Field>
              <Field label="Target name">
                <Input value={targetName} onChange={(e) => setTargetName(e.target.value)} placeholder="portal.acme.example.com" />
              </Field>
              <Field label="Environment">
                <Select value={environment} onChange={(e) => setEnvironment(e.target.value)}>
                  {ENVIRONMENTS.map((v) => <option key={v} value={v}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Platform operator">
                <Input value={platformOperator} onChange={(e) => setPlatformOperator(e.target.value)} placeholder="Acme Insurance Ltd" />
              </Field>
              <Field label="Prepared by">
                <Input value={preparedBy} onChange={(e) => setPreparedBy(e.target.value)} placeholder="Your name or username" />
              </Field>
              <Field label="Approach">
                <Select value={approach} onChange={(e) => setApproach(e.target.value)}>
                  {APPROACHES.map((v) => <option key={v} value={v}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Classification">
                <Select value={classification} onChange={(e) => setClassification(e.target.value)}>
                  {CLASSIFICATIONS.map((v) => <option key={v} value={v}>{v}</option>)}
                </Select>
              </Field>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader><CardTitle className="text-xl">Frameworks</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Pick which methodology / baseline you tested against. These appear on the report cover.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {FRAMEWORK_OPTIONS.map((f) => {
                const on = frameworks.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFrameworks((prev) => on ? prev.filter((x) => x !== f) : [...prev, f])}
                    className={cn(
                      'flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition',
                      on ? 'bg-primary/10 border-primary text-primary' : 'bg-background hover:bg-muted',
                    )}
                  >
                    <span className={cn('h-4 w-4 rounded-sm border flex items-center justify-center', on && 'bg-primary border-primary')}>
                      {on && <Check className="h-3 w-3 text-primary-foreground" />}
                    </span>
                    <span>{f}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardHeader><CardTitle className="text-xl">Test window & review</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Window start">
                <Input type="date" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
              </Field>
              <Field label="Window end">
                <Input type="date" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
              </Field>
            </div>
            <div className="rounded-md border bg-muted/30 p-4 space-y-1 text-sm">
              <div><span className="text-muted-foreground">Client </span>{selectedClient?.name} ({selectedClient?.shortCode})</div>
              <div><span className="text-muted-foreground">Title </span>{title}</div>
              <div><span className="text-muted-foreground">Target </span>{targetName} <span className="text-muted-foreground">({environment})</span></div>
              <div><span className="text-muted-foreground">Approach </span>{approach}</div>
              <div><span className="text-muted-foreground">Classification </span>{classification}</div>
              <div><span className="text-muted-foreground">Frameworks </span>{frameworks.join(', ') || <em>none</em>}</div>
              <div><span className="text-muted-foreground">Operator </span>{platformOperator}</div>
              <div><span className="text-muted-foreground">Prepared by </span>{preparedBy}</div>
            </div>
            <Field label="Notes (optional, visible to you only)">
              <Textarea placeholder="Internal note — not printed on the report. Leaving this for a later slice." disabled />
            </Field>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center justify-between">
        <Button variant="outline" disabled={step === 1} onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}>
          Back
        </Button>
        {step < 3 ? (
          <Button
            disabled={(step === 1 && !step1Valid) || (step === 2 && !step2Valid)}
            onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
          >
            Next
          </Button>
        ) : (
          <Button disabled={!step3Valid || m.isPending} onClick={() => m.mutate()}>
            {m.isPending ? 'Creating…' : 'Create engagement'}
          </Button>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const steps = ['Client & target', 'Frameworks', 'Window & review'];
  return (
    <ol className="flex items-center gap-4 text-sm">
      {steps.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const active = n === step;
        const done = n < step;
        return (
          <li key={label} className="flex items-center gap-2">
            <span className={cn(
              'h-6 w-6 rounded-full flex items-center justify-center text-xs font-semibold',
              active && 'bg-primary text-primary-foreground',
              done && 'bg-primary/20 text-primary',
              !active && !done && 'bg-muted text-muted-foreground',
            )}>
              {done ? <Check className="h-3 w-3" /> : n}
            </span>
            <span className={cn(active ? 'font-medium' : 'text-muted-foreground')}>{label}</span>
            {i < steps.length - 1 && <span className="text-muted-foreground">→</span>}
          </li>
        );
      })}
    </ol>
  );
}
