import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ENGAGEMENT_STAGES, INTAKE_STATUSES, type EngagementStage, type IntakeStatus } from '@security-report/shared';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import type { Engagement } from '../lib/types';
import { useToast } from '../providers/toast.provider';
import { InlineList, type FieldSpec } from '../components/inline-list';
import { Stepper } from '../components/stepper';
import { Stack } from '../components/page';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { Checkbox } from '../components/ui/checkbox';
import { DateInput } from '../components/ui/date-input';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { ListChecks } from '../components/icons';
import {
  AUTHORIZATION_TONE,
  AuthorizationAlert,
  authorizationsKey,
  authorizationState,
  type Authorization,
  type EngagementDocument,
} from './engagement/authorization';
import { DocumentsCard, documentsKey, downloadDocument } from './engagement/documents-card';
import { formatDate } from './engagement/format';

type IntakeItem = { id: string; order: number; label: string; status: IntakeStatus; note?: string | null };
type Contact = { id: string; name: string; role?: string | null; email?: string | null; phone?: string | null; emergency: boolean };

const t = ui.engagement.workspace;
const text = (v: unknown) => (v as string) ?? '';
const errorText = (e: unknown) => codeToText(e instanceof ApiError ? e.code : 'HTTP_0', ui.common.state.genericError);
const routes = (engagementId: string, one: string, many: string) => ({
  list: `engagements/${engagementId}/list${many}`,
  create: `engagements/${engagementId}/create${one}`,
  update: `engagements/${engagementId}/update${one}`,
  remove: `engagements/${engagementId}/delete${one}`,
});

/** What the test needs before it starts, and how far it has come. Nothing here is printed in the report. */
export function WorkspaceTab({ engagement }: { engagement: Engagement }) {
  return (
    <Stack>
      <AuthorizationAlert engagementId={engagement.id} />
      <StageCard engagement={engagement} />
      <IntakeList engagementId={engagement.id} />
      <Authorizations engagementId={engagement.id} />
      <Contacts engagementId={engagement.id} />
      <DocumentsCard engagementId={engagement.id} />
    </Stack>
  );
}

function StageCard({ engagement }: { engagement: Engagement }) {
  const qc = useQueryClient();
  const toast = useToast();
  const setStage = useMutation({
    mutationFn: (stage: EngagementStage) => api.patch(`/engagements/${engagement.id}/setStage`, { stage }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['engagement', engagement.id] }),
    onError: (e) => toast.error(t.stage.failed, errorText(e)),
  });
  const stage = setStage.isPending ? setStage.variables : engagement.stage;
  return (
    <SectionCard
      title={t.stage.title}
      description={t.stage.hints[stage]}
      action={
        <div className="w-44">
          <Select
            aria-label={t.stage.title}
            value={stage}
            disabled={setStage.isPending}
            onChange={(e) => setStage.mutate(e.target.value as EngagementStage)}
          >
            {ENGAGEMENT_STAGES.map((s) => (
              <option key={s} value={s}>
                {t.stage.names[s]}
              </option>
            ))}
          </Select>
        </div>
      }
    >
      {/* Nine steps do not fit a phone: the list above says it there. */}
      <div className="max-sm:hidden">
        <Stepper steps={ENGAGEMENT_STAGES.map((s) => t.stage.names[s])} current={ENGAGEMENT_STAGES.indexOf(stage)} label={t.stage.progress} />
      </div>
    </SectionCard>
  );
}

function IntakeList({ engagementId }: { engagementId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const queryKey = ['intake-items', engagementId];
  const refresh = () => qc.invalidateQueries({ queryKey });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: IntakeStatus }) =>
      api.patch(`/engagements/${engagementId}/updateIntakeItem/${id}`, { status }),
    onSettled: refresh,
    onError: (e) => toast.error(t.intake.failed, errorText(e)),
  });
  const addStandard = useMutation({
    mutationFn: () => api.post<{ added: number }>(`/engagements/${engagementId}/addStandardIntake`, {}),
    onSuccess: ({ added }) => {
      refresh();
      toast.success(added ? t.intake.standardAdded(added) : t.intake.standardComplete);
    },
    onError: (e) => toast.error(t.intake.failed, errorText(e)),
  });

  const statusOptions = INTAKE_STATUSES.map((s) => (
    <option key={s} value={s}>
      {t.intake.statuses[s]}
    </option>
  ));

  const fields: FieldSpec<IntakeItem>[] = [
    {
      key: 'label',
      required: true,
      label: t.intake.label,
      renderEditor: (v, onChange) => (
        <Input aria-label={t.intake.label} value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.intake.labelPlaceholder} />
      ),
    },
    // Before the note: the row menu opens over the last column and would cover the control.
    {
      key: 'status',
      label: t.intake.status,
      width: 'w-44',
      initial: 'waiting',
      // Ticked off straight from the row: this is what changes every day.
      renderCell: (r) => (
        <Select
          aria-label={t.intake.statusOf(r.label)}
          value={setStatus.isPending && setStatus.variables.id === r.id ? setStatus.variables.status : r.status}
          onChange={(e) => setStatus.mutate({ id: r.id, status: e.target.value as IntakeStatus })}
        >
          {statusOptions}
        </Select>
      ),
      renderEditor: (v, onChange) => (
        <Select aria-label={t.intake.status} value={text(v) || 'waiting'} onChange={(e) => onChange(e.target.value)}>
          {statusOptions}
        </Select>
      ),
    },
    {
      key: 'note',
      label: t.intake.note,
      emptyAs: '',
      renderEditor: (v, onChange) => (
        <Textarea aria-label={t.intake.note} rows={2} value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.intake.notePlaceholder} />
      ),
    },
  ];

  return (
    <InlineList<IntakeItem>
      title={t.intake.title}
      description={t.intake.description}
      routes={routes(engagementId, 'IntakeItem', 'IntakeItems')}
      listQueryKey={queryKey}
      fields={fields}
      empty={t.intake.empty}
      rowSummary={(r) => r.label}
      editMode="sheet"
      toolbar={
        <Button variant="outline" size="icon-sm" aria-label={t.intake.addStandard} loading={addStandard.isPending} onClick={() => addStandard.mutate()}>
          <ListChecks aria-hidden="true" />
        </Button>
      }
    />
  );
}

function Authorizations({ engagementId }: { engagementId: string }) {
  const a = t.authorizations;
  const documents = useQuery({
    queryKey: documentsKey(engagementId),
    queryFn: () => api.get<EngagementDocument[]>(`/engagements/${engagementId}/listDocuments`),
  });

  const dateField = (key: 'approvedOn' | 'validFrom' | 'validUntil', label: string): FieldSpec<Authorization> => ({
    key,
    label,
    date: true,
    width: 'w-28',
    renderCell: (r) => <span className="whitespace-nowrap">{formatDate(r[key])}</span>,
    renderEditor: (v, onChange) => <DateInput aria-label={label} value={text(v)} onChange={(e) => onChange(e.target.value)} />,
  });

  const fields: FieldSpec<Authorization>[] = [
    {
      key: 'approvedBy',
      required: true,
      width: 'w-48',
      label: a.approvedBy,
      renderCell: (r) => (
        <span className="flex flex-col">
          {r.approvedBy}
          {r.approverRole && <span className="text-xs font-normal text-muted-foreground">{r.approverRole}</span>}
        </span>
      ),
      renderEditor: (v, onChange) => (
        <Input aria-label={a.approvedBy} value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={a.approvedByPlaceholder} />
      ),
    },
    {
      key: 'approverRole',
      label: a.approverRole,
      hideColumn: true,
      emptyAs: '',
      renderEditor: (v, onChange) => (
        <Input aria-label={a.approverRole} value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={a.approverRolePlaceholder} />
      ),
    },
    { ...dateField('approvedOn', a.approvedOn), required: true },
    { ...dateField('validFrom', a.validFrom), emptyAs: null },
    { ...dateField('validUntil', a.validUntil), emptyAs: null },
    {
      key: 'scope',
      required: true,
      label: a.scope,
      renderEditor: (v, onChange) => (
        <Textarea aria-label={a.scope} rows={3} value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={a.scopePlaceholder} />
      ),
    },
    {
      key: 'documentId',
      label: a.document,
      emptyAs: null,
      renderCell: (r) =>
        r.document ? (
          <Button variant="link" className="h-auto p-0 text-left" onClick={() => downloadDocument(engagementId, r.document!.id)}>
            {r.document.name}
          </Button>
        ) : null,
      renderEditor: (v, onChange) => (
        <Select mayOpenUp aria-label={a.document} value={text(v)} onChange={(e) => onChange(e.target.value)}>
          <option value="">{documents.data?.length ? a.noDocument : a.noDocuments}</option>
          {documents.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      ),
    },
  ];

  return (
    <InlineList<Authorization>
      title={a.title}
      description={a.description}
      routes={routes(engagementId, 'Authorization', 'Authorizations')}
      listQueryKey={authorizationsKey(engagementId)}
      fields={fields}
      extraColumns={[
        {
          label: a.state,
          width: 'w-28',
          render: (r) => {
            const state = authorizationState(r);
            return <Badge tone={AUTHORIZATION_TONE[state]}>{a.states[state]}</Badge>;
          },
        },
      ]}
      empty={a.empty}
      rowSummary={(r) => a.summary(r.approvedBy)}
      editMode="sheet"
    />
  );
}

function Contacts({ engagementId }: { engagementId: string }) {
  const c = t.contacts;
  const plain = (key: 'name' | 'role' | 'email' | 'phone', required = false): FieldSpec<Contact> => ({
    key,
    label: c[key],
    required,
    emptyAs: required ? undefined : '',
    renderEditor: (v, onChange) => (
      <Input aria-label={c[key]} value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={c.placeholders[key]} />
    ),
  });
  const fields: FieldSpec<Contact>[] = [
    plain('name', true),
    plain('role'),
    plain('email'),
    plain('phone'),
    {
      key: 'emergency',
      label: c.emergency,
      width: 'w-32',
      initial: false,
      renderCell: (r) => (r.emergency ? <Badge tone="high">{c.emergencyBadge}</Badge> : null),
      renderEditor: (v, onChange) => <Checkbox label={c.emergencyLabel} checked={v === true} onChange={(e) => onChange(e.target.checked)} />,
    },
  ];
  return (
    <InlineList<Contact>
      title={c.title}
      description={c.description}
      routes={routes(engagementId, 'Contact', 'Contacts')}
      listQueryKey={['engagement-contacts', engagementId]}
      fields={fields}
      empty={c.empty}
      rowSummary={(r) => r.name}
      editMode="sheet"
    />
  );
}
