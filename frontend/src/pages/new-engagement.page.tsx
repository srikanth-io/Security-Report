// New engagement (screens 04a, 04, 04c, 04d): a four-step wizard.
//   1. Client and target  2. Window and approach  3. Frameworks  4. Review
// The form is one local object. Nothing is saved until the last step, so a
// half-filled wizard leaves no rows. Assets are added to the new engagement
// through the scope endpoint right after it is created.
import { useKeptDraft } from '../lib/kept-draft';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, ArrowLeft, ArrowRight } from '../components/icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Client } from '../lib/types';
import { APPROACHES, CLASSIFICATIONS, ENVIRONMENTS, FRAMEWORK_OPTIONS } from '../lib/types';
import { Card, SectionCard } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { DateInput } from '../components/ui/date-input';
import { Select } from '../components/ui/select';
import { Checkbox } from '../components/ui/checkbox';
import { Skeleton } from '../components/ui/misc';
import { ErrorState, Field, FieldGrid, KeyValueList, Page, PageHeader, Stack } from '../components/page';
import { engagementTabHref } from '../components/engagement-header';
import { Stepper } from '../components/stepper';
import { ClientFormDialog } from '../components/home/client-form-dialog';
import { formatDate, optionLabel } from '../components/home/format';
import { useToast } from '../providers/toast.provider';

const t = ui.home.newEngagement;
const LAST_STEP = t.steps.length - 1;

type Asset = { name: string; url: string };

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function NewEngagementPage() {
  const [params] = useSearchParams();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const clients = useQuery({
    queryKey: ['clients'],
    queryFn: () => api.get<Client[]>('/clients/listClients'),
  });

  const [step, setStep] = useState(0);
  const [attempted, setAttempted] = useState(-1);
  const [clientDialog, setClientDialog] = useState(false);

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
  const [assets, setAssets] = useState<Asset[]>([{ name: '', url: '' }]);

  const values = { step, clientId, title, clientReference, targetName, platformOperator, preparedBy, environment, approach, classification, frameworks, windowStart, windowEnd, assets };
  const kept = useKeptDraft({
    key: `new-engagement:${params.get('clientId') ?? ''}`,
    value: values,
    restore: (v) => {
      setStep(v.step);
      setClientId(v.clientId);
      setTitle(v.title);
      setClientReference(v.clientReference);
      setTargetName(v.targetName);
      setPlatformOperator(v.platformOperator);
      setPreparedBy(v.preparedBy);
      setEnvironment(v.environment);
      setApproach(v.approach);
      setClassification(v.classification);
      setFrameworks(v.frameworks);
      setWindowStart(v.windowStart);
      setWindowEnd(v.windowEnd);
      setAssets(v.assets);
    },
  });

  const selectedClient = clients.data?.find((c) => c.id === clientId);
  const filledAssets = assets
    .map((a) => ({ name: a.name.trim(), url: a.url.trim() }))
    .filter((a) => a.name || a.url);

  // Per-step validation. Messages show under the field once Continue is pressed.
  const errors = [
    {
      client: clientId ? null : t.target.clientRequired,
      title: title.trim().length >= 3 ? null : t.target.engagementTitleRequired,
      targetName: targetName.trim().length >= 3 ? null : t.target.targetNameRequired,
      assets: assets.some((a) => {
        const name = a.name.trim();
        const url = a.url.trim();
        return (!!url && !name) || (!!url && !isHttpUrl(url));
      })
        ? t.target.assetUrlInvalid
        : null,
    },
    {
      end: windowStart && windowEnd && windowStart > windowEnd ? t.window.order : null,
      preparedBy: preparedBy.trim().length >= 2 ? null : t.window.preparedByRequired,
    },
    { frameworks: frameworks.length > 0 ? null : t.frameworks.required },
    {},
  ] as const;
  const stepValid = (i: number) => Object.values(errors[i] ?? {}).every((e) => !e);
  const show = (i: number) => attempted >= i && step === i;
  const e0 = errors[0];
  const e1 = errors[1];

  const create = useMutation({
    mutationFn: async () => {
      const engagement = await api.post<{ id: string }>('/engagements/createEngagement', {
        clientId,
        title,
        clientReference: clientReference || undefined,
        platformOperator: platformOperator.trim() || undefined,
        preparedBy,
        targetName,
        environment,
        approach,
        frameworks,
        classification,
        windowStart: windowStart || undefined,
        windowEnd: windowEnd || undefined,
      });
      let failedAssets = 0;
      for (const asset of filledAssets) {
        try {
          await api.post(`/engagements/${engagement.id}/createAsset`, {
            name: asset.name,
            url: asset.url || undefined,
          });
        } catch {
          failedAssets += 1;
        }
      }
      return { id: engagement.id, failedAssets };
    },
    onSuccess: ({ id, failedAssets }) => {
      qc.invalidateQueries({ queryKey: ['engagements'] });
      qc.invalidateQueries({ queryKey: ['clients'] });
      kept.saved(values);
      toast.success(t.created, title);
      if (failedAssets > 0) toast.warning(t.assetsFailed, t.assetsFailedBody(failedAssets));
      navigate(engagementTabHref(id, 'workspace'));
    },
    onError: (e) => {
      toast.error(t.failed, codeToText(e instanceof ApiError ? e.code : null, t.failedBody));
    },
  });

  function next() {
    setAttempted((a) => Math.max(a, step));
    if (!stepValid(step)) return;
    if (step < LAST_STEP) setStep(step + 1);
    else create.mutate();
  }

  function setAsset(i: number, patch: Partial<Asset>) {
    setAssets((list) => list.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  }

  const footer = (
    // Back / Continue sit at the top right of each step card, on its title row.
    <div className="flex items-center gap-2">
      <Button size="icon" aria-label={ui.common.actions.back} variant="outline" onClick={() => (step === 0 ? navigate('/') : setStep(step - 1))}>
        <ArrowLeft aria-hidden="true" />
      </Button>
      <Button size="icon" aria-label={step === LAST_STEP ? t.create : ui.common.actions.continue} onClick={next} loading={create.isPending}>
        <ArrowRight aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <Page
      back={{ to: '/', label: ui.common.back.dashboard }}
      crumbs={[ui.common.crumbs.home, ui.common.crumbs.newEngagement]}
    >
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} />

        <Card className="p-card">
          <Stepper steps={t.steps} current={step} label={t.stepperLabel} />
        </Card>

        {step === 0 && (
          <SectionCard pad="lg" title={t.target.title} action={footer}>
            {clients.isError ? (
              <ErrorState onRetry={() => clients.refetch()} />
            ) : (
              <div className="flex min-w-0 flex-col gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <Field
                    className="min-w-[200px] flex-1"
                    label={t.target.client}
                    htmlFor="ne-client"
                    hint={clients.data?.length === 0 ? t.target.noClients : undefined}
                    error={show(0) && e0.client}
                  >
                    {clients.isLoading ? (
                      <Skeleton className="h-10 rounded-lg" />
                    ) : (
                      <Select
                        id="ne-client"
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        aria-invalid={show(0) && !!e0.client}
                      >
                        <option value="">{t.target.clientPlaceholder}</option>
                        {clients.data?.map((c) => (
                          <option key={c.id} value={c.id}>
                            {t.target.clientOption(c.name, c.shortCode)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Button size="icon" aria-label={t.target.newClient}
                    variant="outline"
                    className={(show(0) && e0.client) || clients.data?.length === 0 ? 'mb-6' : undefined}
                    onClick={() => setClientDialog(true)}
                  >
                    <Plus aria-hidden="true" />
                  </Button>
                </div>

                <Field
                  label={t.target.engagementTitle}
                  htmlFor="ne-title"
                  hint={t.target.engagementTitleHint}
                  error={show(0) && e0.title}
                >
                  <Input
                    id="ne-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    aria-invalid={show(0) && !!e0.title}
                  />
                </Field>

                <FieldGrid className="max-sm:grid-cols-1">
                  <Field label={t.target.targetName} htmlFor="ne-target" error={show(0) && e0.targetName}>
                    <Input
                      id="ne-target"
                      value={targetName}
                      onChange={(e) => setTargetName(e.target.value)}
                      aria-invalid={show(0) && !!e0.targetName}
                    />
                  </Field>
                  <Field
                    label={t.target.operator}
                    htmlFor="ne-operator"
                    hint={t.target.operatorHint}
                   
                  >
                    <Input
                      id="ne-operator"
                      value={platformOperator}
                      onChange={(e) => setPlatformOperator(e.target.value)}
                    />
                  </Field>
                </FieldGrid>

                <div className="flex items-center justify-between gap-3">
                  <div className="text-[13px] font-medium">{t.target.assets}</div>
                  <Button size="icon" aria-label={t.target.addAsset} variant="outline" onClick={() => setAssets((list) => [...list, { name: '', url: '' }])}>
                    <Plus aria-hidden="true" />
                  </Button>
                </div>
                {assets.map((asset, i) => {
                  const name = asset.name.trim();
                  const url = asset.url.trim();
                  const nameError = show(0) && !!url && !name ? t.target.assetNameRequired : null;
                  const urlError = show(0) && !!url && !isHttpUrl(url) ? t.target.assetUrlInvalid : null;
                  return (
                    <div key={i} className="flex items-start gap-3">
                      <FieldGrid className="flex-1 max-sm:grid-cols-1">
                        <Field label={t.target.assetName(i + 1)} htmlFor={`ne-asset-name-${i}`} error={nameError}>
                          <Input
                            id={`ne-asset-name-${i}`}
                            value={asset.name}
                            onChange={(e) => setAsset(i, { name: e.target.value })}
                            aria-invalid={!!nameError}
                          />
                        </Field>
                        <Field label={t.target.assetUrl(i + 1)} htmlFor={`ne-asset-url-${i}`} error={urlError}>
                          <Input
                            id={`ne-asset-url-${i}`}
                            mono
                            value={asset.url}
                            onChange={(e) => setAsset(i, { url: e.target.value })}
                            placeholder={t.target.assetUrlPlaceholder}
                            spellCheck={false}
                            aria-invalid={!!urlError}
                          />
                        </Field>
                      </FieldGrid>
                      {assets.length > 1 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="mt-6"
                          aria-label={t.target.removeAsset(i + 1)}
                          label={ui.common.actions.remove}
                          onClick={() => setAssets((list) => list.filter((_, j) => j !== i))}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        )}

        {step === 1 && (
          <SectionCard pad="lg" title={t.window.title} description={t.window.description} action={footer}>
            <div className="flex min-w-0 flex-col gap-4">
              <FieldGrid className="max-sm:grid-cols-1">
                <Field label={t.window.start} htmlFor="ne-start" hint={t.window.datesHint}>
                  <DateInput
                    id="ne-start"
                    value={windowStart}
                    onChange={(e) => setWindowStart(e.target.value)}
                  />
                </Field>
                <Field label={t.window.end} htmlFor="ne-end" error={show(1) && e1.end}>
                  <DateInput
                    id="ne-end"
                    value={windowEnd}
                    min={windowStart || undefined}
                    onChange={(e) => setWindowEnd(e.target.value)}
                    aria-invalid={show(1) && !!e1.end}
                  />
                </Field>
              </FieldGrid>
              <FieldGrid className="max-sm:grid-cols-1">
                <Field label={t.window.approach} htmlFor="ne-approach">
                  <Select id="ne-approach" value={approach} onChange={(e) => setApproach(e.target.value)}>
                    {APPROACHES.map((v) => (
                      <option key={v} value={v}>
                        {optionLabel('approach', v)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t.window.environment} htmlFor="ne-environment">
                  <Select id="ne-environment" value={environment} onChange={(e) => setEnvironment(e.target.value)}>
                    {ENVIRONMENTS.map((v) => (
                      <option key={v} value={v}>
                        {optionLabel('environment', v)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </FieldGrid>
              <FieldGrid className="max-sm:grid-cols-1">
                <Field label={t.window.preparedBy} htmlFor="ne-prepared" error={show(1) && e1.preparedBy}>
                  <Input
                    id="ne-prepared"
                    value={preparedBy}
                    onChange={(e) => setPreparedBy(e.target.value)}
                    aria-invalid={show(1) && !!e1.preparedBy}
                  />
                </Field>
                <Field label={t.window.clientReference} htmlFor="ne-reference" hint={t.window.clientReferenceHint}>
                  <Input
                    id="ne-reference"
                    mono
                    value={clientReference}
                    onChange={(e) => setClientReference(e.target.value)}
                  />
                </Field>
              </FieldGrid>
              <FieldGrid className="max-sm:grid-cols-1">
                <Field label={t.window.classification} htmlFor="ne-classification">
                  <Select
                    id="ne-classification"
                    value={classification}
                    onChange={(e) => setClassification(e.target.value)}
                  >
                    {CLASSIFICATIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </Select>
                </Field>
              </FieldGrid>
            </div>
          </SectionCard>
        )}

        {step === 2 && (
          <SectionCard
            pad="lg"
            action={footer}
            title={t.frameworks.title}
            description={t.frameworks.description}
          >
            <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
              <legend className="sr-only">{t.frameworks.group}</legend>
              {FRAMEWORK_OPTIONS.map((f) => (
                <Checkbox
                  key={f}
                  label={f}
                  checked={frameworks.includes(f)}
                  onChange={(e) =>
                    setFrameworks((prev) => (e.target.checked ? [...prev, f] : prev.filter((x) => x !== f)))
                  }
                />
              ))}
              {show(2) && errors[2].frameworks && (
                <div role="alert" className="text-xs text-sev-critical">
                  {errors[2].frameworks}
                </div>
              )}
            </fieldset>
          </SectionCard>
        )}

        {step === 3 && (
          <SectionCard pad="lg" title={t.review.title} action={footer}>
            <KeyValueList
              className="gap-2.5"
              rows={[
                { label: t.review.client, value: selectedClient?.name },
                { label: t.review.engagement, value: title },
                { label: t.review.target, value: targetName },
                { label: t.review.operator, value: platformOperator },
                { label: t.review.environment, value: optionLabel('environment', environment) },
                { label: t.review.approach, value: optionLabel('approach', approach) },
                {
                  label: t.review.window,
                  value: [windowStart, windowEnd].filter(Boolean).map(formatDate).join(' – '),
                },
                { label: t.review.clientReference, value: clientReference, mono: true },
                { label: t.review.preparedBy, value: preparedBy },
                { label: t.review.classification, value: classification },
                { label: t.review.assets, value: filledAssets.length > 0 ? filledAssets.length : null },
                { label: t.review.frameworks, value: frameworks.join(', ') },
              ]}
            />
          </SectionCard>
        )}
      </Stack>

      <ClientFormDialog
        open={clientDialog}
        onClose={() => setClientDialog(false)}
        onSaved={(client) => setClientId(client.id)}
      />
    </Page>
  );
}
