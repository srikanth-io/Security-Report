import { ui } from '@security-report/content';
import { InlineList, type FieldSpec } from '../components/inline-list';
import { Input } from '../components/ui/input';
import { DateInput } from '../components/ui/date-input';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { Badge, type Tone } from '../components/ui/badge';
import { Tabs, TabsContent } from '../components/ui/tabs';
import { Mono, Stack } from '../components/page';
import { formatDate } from './engagement/format';

type Asset = { id: string; name: string; url?: string | null; stackNotes?: string | null };
type ScopeNote = { id: string; kind: 'exclusion' | 'constraint'; text: string };
type Tool = { id: string; name: string; use: string };
type TestAccount = {
  id: string;
  role: string;
  tenant?: string | null;
  maskedIdentifier: string;
  notes?: string | null;
};
type Incident = { id: string; date: string; description: string; cleanupStatus: string };
export type Phase = {
  id: string;
  order: number;
  name: string;
  description?: string | null;
  status: 'pending' | 'in-progress' | 'done' | 'skipped';
};

const PHASE_STATUSES: Phase['status'][] = ['pending', 'in-progress', 'done', 'skipped'];
const PHASE_TONE: Record<Phase['status'], Tone> = {
  pending: 'neutral',
  'in-progress': 'low',
  done: 'ok',
  skipped: 'neutral',
};

export const SCOPE_SECTIONS = ['assets', 'exclusions', 'tools', 'phases', 'accounts', 'incidents'] as const;
export type ScopeSection = (typeof SCOPE_SECTIONS)[number];
export const isScopeSection = (v: string | null): v is ScopeSection => !!v && (SCOPE_SECTIONS as readonly string[]).includes(v);

const text = (v: unknown) => (v as string) ?? '';

/**
 * Scope and methodology (L08, L08b, L08c). One segmented control, one list
 * per section, each driven by the generic InlineList. The backend keeps
 * exclusions and constraints in one ScopeNote table keyed on `kind`; they are
 * split here with listFilter + defaultsOnCreate so the kind is never typed.
 */
/** `section` is picked in the engagement header (Scope tab only), before the round selector. */
export function ScopeTab({ engagementId, section }: { engagementId: string; section: ScopeSection }) {
  const t = ui.engagement.scope;

  const assetFields: FieldSpec<Asset>[] = [
    {
      key: 'name',
      required: true,
      label: t.assets.name,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.assets.namePlaceholder} />
      ),
    },
    {
      key: 'url',
      label: t.assets.url,
      renderCell: (r) => (r.url ? <Mono>{r.url}</Mono> : null),
      renderEditor: (v, onChange) => (
        <Input mono value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.assets.urlPlaceholder} />
      ),
    },
    {
      key: 'stackNotes',
      label: t.assets.stack,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.assets.stackPlaceholder} />
      ),
    },
  ];

  const noteFields: FieldSpec<ScopeNote>[] = [
    {
      key: 'text',
      required: true,
      label: t.note.text,
      renderEditor: (v, onChange) => (
        <Textarea
          rows={2}
          aria-label={t.note.text}
          value={text(v)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t.note.placeholder}
        />
      ),
    },
  ];

  const toolFields: FieldSpec<Tool>[] = [
    {
      key: 'name',
      required: true,
      label: t.tools.name,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.tools.namePlaceholder} />
      ),
    },
    {
      key: 'use',
      required: true,
      label: t.tools.use,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.tools.usePlaceholder} />
      ),
    },
  ];

  const phaseFields: FieldSpec<Phase>[] = [
    {
      key: 'name',
      required: true,
      label: t.phases.name,
      // The order is assigned by the API when the phase is created.
      renderCell: (r) => (
        <span className="flex items-baseline gap-2.5">
          <Mono className="w-5 shrink-0 text-right text-muted-foreground">{r.order}</Mono>
          {r.name}
        </span>
      ),
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.phases.namePlaceholder} />
      ),
    },
    {
      key: 'description',
      label: t.phases.detail,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.phases.detailPlaceholder} />
      ),
    },
    {
      key: 'status',
      label: t.phases.status,
      width: 'w-44',
      initial: 'pending',
      renderCell: (r) => (
        <Badge tone={PHASE_TONE[r.status] ?? 'neutral'}>{t.phases.statusLabel[r.status] ?? r.status}</Badge>
      ),
      renderEditor: (v, onChange) => (
        <Select value={text(v) || 'pending'} onChange={(e) => onChange(e.target.value)}>
          {PHASE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t.phases.statusLabel[s]}
            </option>
          ))}
        </Select>
      ),
    },
  ];

  const accountFields: FieldSpec<TestAccount>[] = [
    {
      key: 'role',
      required: true,
      label: t.accounts.role,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.accounts.rolePlaceholder} />
      ),
    },
    {
      key: 'tenant',
      label: t.accounts.tenant,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.accounts.tenantPlaceholder} />
      ),
    },
    {
      key: 'maskedIdentifier',
      required: true,
      label: t.accounts.identifier,
      renderCell: (r) => <Mono>{r.maskedIdentifier}</Mono>,
      renderEditor: (v, onChange) => (
        <Input
          mono
          value={text(v)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t.accounts.identifierPlaceholder}
        />
      ),
    },
    {
      key: 'notes',
      label: t.accounts.notes,
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.accounts.notesPlaceholder} />
      ),
    },
  ];

  const incidentFields: FieldSpec<Incident>[] = [
    {
      key: 'date',
      required: true,
      label: t.incidents.date,
      date: true,
      width: 'w-40',
      renderCell: (r) => <span className="whitespace-nowrap">{formatDate(r.date)}</span>,
      renderEditor: (v, onChange) => (
        <DateInput value={text(v).slice(0, 10)} onChange={(e) => onChange(e.target.value)} />
      ),
    },
    {
      key: 'description',
      required: true,
      label: t.incidents.what,
      renderEditor: (v, onChange) => (
        <Textarea
          rows={2}
          value={text(v)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t.incidents.whatPlaceholder}
        />
      ),
    },
    {
      key: 'cleanupStatus',
      required: true,
      label: t.incidents.cleanup,
      width: 'w-56',
      renderCell: (r) => (r.cleanupStatus ? <Badge>{r.cleanupStatus}</Badge> : null),
      renderEditor: (v, onChange) => (
        <Input value={text(v)} onChange={(e) => onChange(e.target.value)} placeholder={t.incidents.cleanupPlaceholder} />
      ),
    },
  ];

  return (
    <Tabs value={section} className="flex min-w-0 flex-col gap-[var(--section-gap)]">

      <TabsContent value="assets" className="mt-0">
        <InlineList<Asset>
          title={t.assets.title}
          description={t.assets.description}
          routes={{ list: `engagements/${engagementId}/listAssets`, create: `engagements/${engagementId}/createAsset`, update: `engagements/${engagementId}/updateAsset`, remove: `engagements/${engagementId}/deleteAsset` }}
          listQueryKey={['assets', engagementId]}
          fields={assetFields}
          empty={t.assets.empty}
          rowSummary={(r) => r.name}
        />
      </TabsContent>

      <TabsContent value="exclusions" className="mt-0">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] items-start gap-[var(--section-gap)]">
          <InlineList<ScopeNote>
            title={t.exclusions.title}
            description={t.exclusions.description}
            routes={{ list: `engagements/${engagementId}/listScopeNotes`, create: `engagements/${engagementId}/createScopeNote`, update: `engagements/${engagementId}/updateScopeNote`, remove: `engagements/${engagementId}/deleteScopeNote` }}
            listQueryKey={['scope-notes', engagementId]}
            fields={noteFields}
            defaultsOnCreate={{ kind: 'exclusion' }}
            listFilter={(r) => r.kind === 'exclusion'}
            empty={t.exclusions.empty}
            rowSummary={(r) => r.text.slice(0, 40)}
          />
          <InlineList<ScopeNote>
            title={t.constraints.title}
            description={t.constraints.description}
            routes={{ list: `engagements/${engagementId}/listScopeNotes`, create: `engagements/${engagementId}/createScopeNote`, update: `engagements/${engagementId}/updateScopeNote`, remove: `engagements/${engagementId}/deleteScopeNote` }}
            listQueryKey={['scope-notes', engagementId]}
            fields={noteFields}
            defaultsOnCreate={{ kind: 'constraint' }}
            listFilter={(r) => r.kind === 'constraint'}
            empty={t.constraints.empty}
            rowSummary={(r) => r.text.slice(0, 40)}
          />
        </div>
      </TabsContent>

      <TabsContent value="tools" className="mt-0">
        <InlineList<Tool>
          title={t.tools.title}
          description={t.tools.description}
          routes={{ list: `engagements/${engagementId}/listTools`, create: `engagements/${engagementId}/createTool`, update: `engagements/${engagementId}/updateTool`, remove: `engagements/${engagementId}/deleteTool` }}
          listQueryKey={['tools', engagementId]}
          fields={toolFields}
          empty={t.tools.empty}
          rowSummary={(r) => r.name}
        />
      </TabsContent>

      <TabsContent value="phases" className="mt-0">
        <InlineList<Phase>
          title={t.phases.title}
          description={t.phases.description}
          routes={{ list: `engagements/${engagementId}/listPhases`, create: `engagements/${engagementId}/createPhase`, update: `engagements/${engagementId}/updatePhase`, remove: `engagements/${engagementId}/deletePhase` }}
          listQueryKey={['phases', engagementId]}
          fields={phaseFields}
          empty={t.phases.empty}
          rowSummary={(r) => r.name}
        />
      </TabsContent>

      <TabsContent value="accounts" className="mt-0">
        <InlineList<TestAccount>
          title={t.accounts.title}
          description={t.accounts.description}
          routes={{ list: `engagements/${engagementId}/listTestAccounts`, create: `engagements/${engagementId}/createTestAccount`, update: `engagements/${engagementId}/updateTestAccount`, remove: `engagements/${engagementId}/deleteTestAccount` }}
          listQueryKey={['test-accounts', engagementId]}
          fields={accountFields}
          empty={t.accounts.empty}
          rowSummary={(r) => r.role}
        />
      </TabsContent>

      <TabsContent value="incidents" className="mt-0">
        <Stack>
          <InlineList<Incident>
            title={t.incidents.title}
            description={t.incidents.description}
            routes={{ list: `engagements/${engagementId}/listIncidents`, create: `engagements/${engagementId}/createIncident`, update: `engagements/${engagementId}/updateIncident`, remove: `engagements/${engagementId}/deleteIncident` }}
            listQueryKey={['incidents', engagementId]}
            fields={incidentFields}
            empty={t.incidents.empty}
            rowSummary={(r) => formatDate(r.date)}
          />
        </Stack>
      </TabsContent>
    </Tabs>
  );
}
