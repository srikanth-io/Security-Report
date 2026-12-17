import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import type { FindingListItem } from '../lib/types';
import { InlineList, type FieldSpec } from '../components/inline-list';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';

type Phase = {
  id: string;
  order: number;
  name: string;
  description?: string | null;
  status: 'pending' | 'in-progress' | 'done' | 'skipped';
};

type TestCase = {
  id: string;
  code: string;
  title: string;
  phaseId?: string | null;
  owaspRef?: string | null;
  result: 'pass' | 'fail' | 'not-tested' | 'n/a';
  findingId?: string | null;
};

const PHASE_STATUSES: Phase['status'][] = ['pending', 'in-progress', 'done', 'skipped'];
const TEST_RESULTS: TestCase['result'][] = ['pass', 'fail', 'not-tested', 'n/a'];

const STATUS_TONE: Record<Phase['status'], string> = {
  pending: 'bg-muted text-muted-foreground',
  'in-progress': 'bg-primary/15 text-primary',
  done: 'bg-ok/15 text-ok',
  skipped: 'bg-sev-informational/20 text-muted-foreground',
};

const RESULT_TONE: Record<TestCase['result'], string> = {
  pass: 'bg-ok/15 text-ok',
  fail: 'bg-destructive/15 text-destructive',
  'not-tested': 'bg-muted text-muted-foreground',
  'n/a': 'bg-sev-informational/20 text-muted-foreground',
};

/**
 * Coverage checklist. Two stacked sections: the methodology phases
 * (ordered, each with a status) and the test cases that live under
 * them. A test case can be linked to a finding — when it fails and the
 * tester has already logged the issue — and shown with the OWASP
 * category it maps to (feeds the Appendix A OWASP coverage table at
 * render time).
 */
export function CoverageTab({ engagementId }: { engagementId: string }) {
  const phasesQ = useQuery({
    queryKey: ['phases', engagementId],
    queryFn: () => api.get<Phase[]>(`/engagements/${engagementId}/phases`),
  });
  const findingsQ = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/findings`),
  });

  const phaseById = useMemo(() => {
    const m = new Map<string, Phase>();
    for (const p of phasesQ.data ?? []) m.set(p.id, p);
    return m;
  }, [phasesQ.data]);

  const findingById = useMemo(() => {
    const m = new Map<string, FindingListItem>();
    for (const f of findingsQ.data ?? []) m.set(f.id, f);
    return m;
  }, [findingsQ.data]);

  const phaseFields: FieldSpec<Phase>[] = [
    {
      key: 'order',
      label: '#',
      width: 'w-16',
      renderCell: (r) => <span className="font-mono text-xs">{r.order}</span>,
      renderEditor: (v, onChange) => (
        <Input
          type="number"
          value={(v as number) ?? 0}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-16"
        />
      ),
    },
    {
      key: 'name',
      label: 'Phase',
      width: 'w-64',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Reconnaissance" />
      ),
    },
    {
      key: 'description',
      label: 'Description',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="Passive + active enumeration" />
      ),
    },
    {
      key: 'status',
      label: 'Status',
      width: 'w-36',
      renderCell: (r) => (
        <span
          className={cn(
            'inline-block rounded px-2 py-0.5 text-xs capitalize',
            STATUS_TONE[r.status] ?? 'bg-muted text-muted-foreground',
          )}
        >
          {r.status}
        </span>
      ),
      renderEditor: (v, onChange) => (
        <Select value={(v as string) ?? 'pending'} onChange={(e) => onChange(e.target.value)}>
          {PHASE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      ),
      initial: 'pending',
    },
  ];

  const testCaseFields: FieldSpec<TestCase>[] = [
    {
      key: 'code',
      label: 'Code',
      width: 'w-28',
      renderCell: (r) => <span className="font-mono text-xs">{r.code}</span>,
      renderEditor: (v, onChange) => (
        <Input
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="BAC-012"
          className="font-mono text-xs"
        />
      ),
    },
    {
      key: 'title',
      label: 'Test case',
      renderEditor: (v, onChange) => (
        <Input
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Vertical privilege escalation on /admin"
        />
      ),
    },
    {
      key: 'phaseId',
      label: 'Phase',
      width: 'w-56',
      renderCell: (r) =>
        r.phaseId && phaseById.get(r.phaseId) ? (
          <span className="text-xs">{phaseById.get(r.phaseId)!.name}</span>
        ) : (
          <span className="text-muted-foreground text-xs">—</span>
        ),
      renderEditor: (v, onChange) => (
        <Select value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">— unassigned —</option>
          {(phasesQ.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.order}. {p.name}
            </option>
          ))}
        </Select>
      ),
    },
    {
      key: 'owaspRef',
      label: 'OWASP',
      width: 'w-40',
      renderCell: (r) =>
        r.owaspRef ? <span className="text-xs">{r.owaspRef}</span> : <span className="text-muted-foreground text-xs">—</span>,
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="A01:2025" />
      ),
    },
    {
      key: 'result',
      label: 'Result',
      width: 'w-32',
      renderCell: (r) => (
        <span
          className={cn(
            'inline-block rounded px-2 py-0.5 text-xs capitalize',
            RESULT_TONE[r.result] ?? 'bg-muted text-muted-foreground',
          )}
        >
          {r.result}
        </span>
      ),
      renderEditor: (v, onChange) => (
        <Select value={(v as string) ?? 'not-tested'} onChange={(e) => onChange(e.target.value)}>
          {TEST_RESULTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      ),
      initial: 'not-tested',
    },
    {
      key: 'findingId',
      label: 'Linked finding',
      width: 'w-56',
      renderCell: (r) => {
        if (!r.findingId) return <span className="text-muted-foreground text-xs">—</span>;
        const f = findingById.get(r.findingId);
        return f ? (
          <span className="font-mono text-xs">
            {f.code} <span className="text-muted-foreground font-sans">· {f.shortTitle ?? f.title}</span>
          </span>
        ) : (
          <span className="text-muted-foreground text-xs">unknown</span>
        );
      },
      renderEditor: (v, onChange) => (
        <Select value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">— unlinked —</option>
          {(findingsQ.data ?? []).map((f) => (
            <option key={f.id} value={f.id}>
              {f.code} · {f.shortTitle ?? f.title}
            </option>
          ))}
        </Select>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <InlineList<Phase>
        title="Methodology phases"
        description="Ordered phases carried into the scope section of the report; status chips roll up to Appendix A."
        endpoint={`engagements/${engagementId}/phases`}
        listQueryKey={['phases', engagementId]}
        fields={phaseFields}
        empty="No phases set up yet. Add one — for example 'Reconnaissance', 'Authentication', 'Authorization'."
        rowSummary={(r) => r.name}
      />

      <InlineList<TestCase>
        title="Test cases"
        description="The coverage checklist. Each fail without a linked finding becomes a warning on validate; failures with a finding feed the OWASP coverage figure."
        endpoint={`engagements/${engagementId}/test-cases`}
        listQueryKey={['test-cases', engagementId]}
        fields={testCaseFields}
        empty="No test cases yet."
        rowSummary={(r) => r.code}
      />
    </div>
  );
}
