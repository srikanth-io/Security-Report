import { api } from '../lib/api';
import { InlineList, type FieldSpec } from '../components/inline-list';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';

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

/**
 * Scope & methodology. Six sections stacked top to bottom, each driven
 * by the generic InlineList. Per CLAUDE.md §8 the backend splits
 * exclusions and constraints into one ScopeNote table keyed on `kind`;
 * we split them visually using the InlineList's listFilter and
 * defaultsOnCreate so the tester doesn't have to pick kind on every add.
 */
export function ScopeTab({ engagementId }: { engagementId: string }) {
  // keep api live for future endpoints below
  void api;

  const assetFields: FieldSpec<Asset>[] = [
    {
      key: 'name',
      label: 'Asset',
      width: 'w-56',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Portal login" />
      ),
    },
    {
      key: 'url',
      label: 'URL',
      width: 'w-80',
      renderCell: (r) =>
        r.url ? <span className="font-mono text-xs">{r.url}</span> : <span className="text-muted-foreground text-xs">—</span>,
      renderEditor: (v, onChange) => (
        <Input
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://portal.example.com/login"
          className="font-mono text-xs"
        />
      ),
    },
    {
      key: 'stackNotes',
      label: 'Stack / notes',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Nginx, React, Node, PostgreSQL" />
      ),
    },
  ];

  const toolFields: FieldSpec<Tool>[] = [
    {
      key: 'name',
      label: 'Tool',
      width: 'w-56',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Burp Suite Pro" />
      ),
    },
    {
      key: 'use',
      label: 'Used for',
      renderEditor: (v, onChange) => (
        <Input
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Intercepting proxy, repeater, intruder"
        />
      ),
    },
  ];

  const accountFields: FieldSpec<TestAccount>[] = [
    {
      key: 'role',
      label: 'Role',
      width: 'w-40',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="broker-admin" />
      ),
    },
    {
      key: 'tenant',
      label: 'Tenant',
      width: 'w-40',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Tenant A" />
      ),
    },
    {
      key: 'maskedIdentifier',
      label: 'Identifier (masked)',
      width: 'w-56',
      renderCell: (r) => <span className="font-mono text-xs">{r.maskedIdentifier}</span>,
      renderEditor: (v, onChange) => (
        <Input
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="svc.broker-admin.****@example.com"
          className="font-mono text-xs"
        />
      ),
    },
    {
      key: 'notes',
      label: 'Notes',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="2FA disabled for the test window" />
      ),
    },
  ];

  const incidentFields: FieldSpec<Incident>[] = [
    {
      key: 'date',
      label: 'Date',
      width: 'w-32',
      renderCell: (r) => <span className="font-mono text-xs">{r.date?.slice(0, 10)}</span>,
      renderEditor: (v, onChange) => (
        <Input
          type="date"
          value={((v as string) ?? '').slice(0, 10)}
          onChange={(e) => onChange(e.target.value)}
        />
      ),
    },
    {
      key: 'description',
      label: 'Description',
      renderEditor: (v, onChange) => (
        <Textarea
          rows={2}
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="500 responses observed for 3 minutes on /api/quote; restored by the target team."
        />
      ),
    },
    {
      key: 'cleanupStatus',
      label: 'Cleanup',
      width: 'w-40',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Nothing to clean up" />
      ),
    },
  ];

  const noteFields: FieldSpec<ScopeNote>[] = [
    {
      key: 'text',
      label: 'Text',
      renderEditor: (v, onChange) => (
        <Textarea
          rows={2}
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Short sentence stating the rule."
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <InlineList<Asset>
        title="In-scope assets"
        description="Hosts, URLs, APIs and other targets covered by this engagement."
        endpoint={`engagements/${engagementId}/assets`}
        listQueryKey={['assets', engagementId]}
        fields={assetFields}
        empty="No assets yet."
        rowSummary={(r) => r.name}
      />

      <InlineList<ScopeNote>
        title="Exclusions"
        description="Out of scope. Printed before the methodology."
        endpoint={`engagements/${engagementId}/scope-notes`}
        listQueryKey={['scope-notes', engagementId]}
        fields={noteFields}
        defaultsOnCreate={{ kind: 'exclusion' }}
        listFilter={(r) => r.kind === 'exclusion'}
        empty="No exclusions recorded."
        rowSummary={(r) => r.text.slice(0, 40)}
      />

      <InlineList<ScopeNote>
        title="Constraints"
        description="Rules of engagement: windows, deny-lists, caveats."
        endpoint={`engagements/${engagementId}/scope-notes`}
        listQueryKey={['scope-notes', engagementId]}
        fields={noteFields}
        defaultsOnCreate={{ kind: 'constraint' }}
        listFilter={(r) => r.kind === 'constraint'}
        empty="No constraints recorded."
        rowSummary={(r) => r.text.slice(0, 40)}
      />

      <InlineList<Tool>
        title="Tools used"
        description="Appears in Appendix A for auditability."
        endpoint={`engagements/${engagementId}/tools`}
        listQueryKey={['tools', engagementId]}
        fields={toolFields}
        empty="No tools recorded."
        rowSummary={(r) => r.name}
      />

      <InlineList<TestAccount>
        title="Test accounts"
        description="Only the masked identifier is stored; real credentials stay out of the tool."
        endpoint={`engagements/${engagementId}/test-accounts`}
        listQueryKey={['test-accounts', engagementId]}
        fields={accountFields}
        empty="No test accounts configured."
        rowSummary={(r) => r.role}
      />

      <InlineList<Incident>
        title="Incident log"
        description="Anything unexpected during testing, with cleanup status. Printed as Appendix B when non-empty."
        endpoint={`engagements/${engagementId}/incidents`}
        listQueryKey={['incidents', engagementId]}
        fields={incidentFields}
        empty="No incidents logged."
        rowSummary={(r) => r.date?.slice(0, 10)}
      />
    </div>
  );
}
