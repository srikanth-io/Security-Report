import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
import { api } from '../lib/api';
import type { FindingListItem } from '../lib/types';
import { InlineList, type FieldSpec } from '../components/inline-list';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { SearchInput } from '../components/ui/search-input';
import { Select } from '../components/ui/select';
import { Progress, Skeleton } from '../components/ui/misc';
import { ResultBadge } from '../components/status-badge';
import { Mono, Stack } from '../components/page';
import { owaspShort } from './engagement/format';
import type { Phase } from './engagement-scope.tab';
import { Download, ListChecks, Upload } from '../components/icons';
import { downloadText, toCsv } from '../lib/transfer';
import { useToast } from '../providers/toast.provider';
import { TestCaseImportDialog } from './engagement/test-case-import-dialog';
import { Button } from '../components/ui/button';
import { ApplyChecklistDialog } from './checklists/apply-checklist-dialog';

type TestCase = {
  id: string;
  code: string;
  title: string;
  phaseId?: string | null;
  owaspRef?: string | null;
  result: 'pass' | 'fail' | 'not-tested' | 'n/a';
  findingId?: string | null;
};

const TEST_RESULTS: TestCase['result'][] = ['pass', 'fail', 'not-tested', 'n/a'];

// The API stores "not-tested"; the shared result labels are keyed "not tested".
const resultKey = (r: string) => (r === 'not-tested' ? 'not tested' : r);
const resultLabel = (r: string) => (ui.common.testResult as Record<string, string>)[resultKey(r)] ?? r;

/**
 * Coverage checklist (L09): how much of the checklist was run, then the test
 * cases with search and filters. A case can be linked to the finding it
 * produced; the OWASP reference feeds the derived coverage tables.
 */
export function CoverageTab({ engagementId, roundId }: { engagementId: string; roundId?: string }) {
  const t = ui.engagement.coverage;
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [applyOpen, setApplyOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const toast = useToast();
  const ct = ui.engagement.coverageTransfer;

  const exportCsv = () => {
    const all = casesQ.data ?? [];
    const rows = all.map((c) => {
      const p = c.phaseId ? phaseById.get(c.phaseId) : undefined;
      const f = c.findingId ? findingById.get(c.findingId) : undefined;
      return [c.code, c.title, p ? t.phaseOption(p.order, p.name) : '', c.owaspRef ?? '', resultLabel(c.result), f?.code ?? ''];
    });
    downloadText(`coverage-${engagementId.slice(-6)}.csv`, toCsv(ct.header, rows), 'text/csv;charset=utf-8');
    toast.success(ct.exported(all.length));
  };

  const phasesQ = useQuery({
    queryKey: ['phases', engagementId],
    queryFn: () => api.get<Phase[]>(`/engagements/${engagementId}/listPhases`),
  });
  const findingsQ = useQuery({
    queryKey: ['findings', engagementId],
    queryFn: () => api.get<FindingListItem[]>(`/engagements/${engagementId}/listFindings`),
  });
  // Same key and endpoint as the list below, so the summary follows every edit.
  const casesQ = useQuery({
    queryKey: ['test-cases', engagementId],
    queryFn: () => api.get<TestCase[]>(`/engagements/${engagementId}/listTestCases`),
  });

  const phaseById = useMemo(() => new Map((phasesQ.data ?? []).map((p) => [p.id, p])), [phasesQ.data]);
  const findingById = useMemo(() => new Map((findingsQ.data ?? []).map((f) => [f.id, f])), [findingsQ.data]);

  const summary = useMemo(() => {
    const all = casesQ.data ?? [];
    const count = (r: TestCase['result']) => all.filter((c) => c.result === r).length;
    const notTested = count('not-tested');
    return { total: all.length, run: all.length - notTested, failed: count('fail'), passed: count('pass'), na: count('n/a') };
  }, [casesQ.data]);

  const needle = search.trim().toLowerCase();
  const matches = (r: TestCase) =>
    (!needle || r.code.toLowerCase().includes(needle) || r.title.toLowerCase().includes(needle)) &&
    (!phaseFilter || r.phaseId === phaseFilter) &&
    (!resultFilter || r.result === resultFilter);

  const fields: FieldSpec<TestCase>[] = [
    {
      key: 'code',
      required: true,
      label: t.code,
      width: 'w-36',
      // One line: a code breaks at its hyphens otherwise.
      renderCell: (r) => (
        <span className="whitespace-nowrap">
          <Mono>{r.code}</Mono>
        </span>
      ),
      renderEditor: (v, onChange) => (
        <Input mono value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={t.codePlaceholder} />
      ),
    },
    {
      key: 'title',
      required: true,
      label: t.name,
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={t.namePlaceholder} />
      ),
    },
    {
      key: 'phaseId',
      label: t.phase,
      width: 'w-48',
      editWidth: 320,
      // No phases in this engagement: the column would only be empty.
      hideColumn: phasesQ.data?.length === 0,
      renderCell: (r) => {
        const p = r.phaseId ? phaseById.get(r.phaseId) : undefined;
        return p ? <span className="text-[13px]">{t.phaseOption(p.order, p.name)}</span> : null;
      },
      renderEditor: (v, onChange) => (
        <Select value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">{t.unassigned}</option>
          {(phasesQ.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {t.phaseOption(p.order, p.name)}
            </option>
          ))}
        </Select>
      ),
    },
    {
      key: 'owaspRef',
      label: t.owasp,
      width: 'w-24',
      renderCell: (r) => (r.owaspRef ? <Mono>{owaspShort(r.owaspRef)}</Mono> : null),
      renderEditor: (v, onChange) => (
        <Input mono value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={t.owaspPlaceholder} />
      ),
    },
    {
      key: 'result',
      label: t.result,
      width: 'w-28',
      initial: 'not-tested',
      renderCell: (r) => <ResultBadge result={resultKey(r.result)} />,
      renderEditor: (v, onChange) => (
        <Select value={(v as string) ?? 'not-tested'} onChange={(e) => onChange(e.target.value)}>
          {TEST_RESULTS.map((s) => (
            <option key={s} value={s}>
              {resultLabel(s)}
            </option>
          ))}
        </Select>
      ),
    },
    {
      key: 'findingId',
      label: t.finding,
      width: 'w-24',
      editWidth: 440,
      renderCell: (r) => {
        const f = r.findingId ? findingById.get(r.findingId) : undefined;
        if (!f) return null;
        return roundId ? (
          <Link
            to={`/engagements/${engagementId}/rounds/${roundId}/findings/${f.id}`}
            className="font-mono text-[13px] font-medium"
          >
            {f.code}
          </Link>
        ) : (
          <Mono>{f.code}</Mono>
        );
      },
      renderEditor: (v, onChange) => (
        <Select value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">{t.unlinked}</option>
          {(findingsQ.data ?? []).map((f) => (
            <option key={f.id} value={f.id}>
              {t.findingOption(f.code, f.shortTitle ?? f.title)}
            </option>
          ))}
        </Select>
      ),
    },
  ];

  return (
    <Stack>
      <ApplyChecklistDialog engagementId={engagementId} open={applyOpen} onOpenChange={setApplyOpen} />
      <TestCaseImportDialog engagementId={engagementId} open={importOpen} onOpenChange={setImportOpen} />
      {casesQ.isLoading && (
        <Card className="p-card" role="status" aria-label={t.loading}>
          <Skeleton className="mb-2 h-4 w-64" />
          <Skeleton className="h-2 w-full" />
        </Card>
      )}
      {summary.total > 0 && (
        <Card className="p-card">
          <div className="mb-1.5 flex flex-wrap justify-between gap-x-4 text-[13px]">
            <span className="font-medium">{t.run(summary.run, summary.total)}</span>
            <span className="text-muted-foreground">{t.breakdown(summary.failed, summary.passed, summary.na)}</span>
          </div>
          <Progress label={t.progress} value={(summary.run / summary.total) * 100} />
        </Card>
      )}

      <InlineList<TestCase>
        title={t.title}
        description={t.description}
        toolbar={
          // Search and filters stay with the table; the buttons are in the title section.
          summary.total > 0 ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
              <div className="w-full sm:w-[260px]">
                <SearchInput
                  aria-label={t.search}
                  placeholder={t.search}
                  value={search}
                  onSearch={setSearch}
                />
              </div>
              {(phasesQ.data?.length ?? 0) > 0 && (
                <div className="w-full sm:w-[220px]">
                  <Select aria-label={t.phaseFilter} value={phaseFilter} onChange={(e) => setPhaseFilter(e.target.value)}>
                    <option value="">{t.allPhases}</option>
                    {phasesQ.data?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {t.phaseOption(p.order, p.name)}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="w-full sm:w-[160px]">
                <Select aria-label={t.resultFilter} value={resultFilter} onChange={(e) => setResultFilter(e.target.value)}>
                  <option value="">{t.allResults}</option>
                  {TEST_RESULTS.map((r) => (
                    <option key={r} value={r}>
                      {resultLabel(r)}
                    </option>
                  ))}
                </Select>
              </div>
          </div>
          ) : undefined
        }
        headerButtons={
          <>
            <Button size="icon" aria-label={ct.exportCsv} variant="outline" onClick={exportCsv} disabled={!summary.total}>
              <Download aria-hidden="true" />
            </Button>
            <Button size="icon" aria-label={ct.importCsv} variant="outline" onClick={() => setImportOpen(true)}>
              <Upload aria-hidden="true" />
            </Button>
            <Button size="icon" aria-label={ui.recon.checklists.apply.action} variant="outline" onClick={() => setApplyOpen(true)}>
              <ListChecks aria-hidden="true" />
            </Button>
          </>
        }
        routes={{ list: `engagements/${engagementId}/listTestCases`, create: `engagements/${engagementId}/createTestCase`, update: `engagements/${engagementId}/updateTestCase`, remove: `engagements/${engagementId}/deleteTestCase` }}
        listQueryKey={['test-cases', engagementId]}
        fields={fields}
        listFilter={matches}
        empty={summary.total > 0 ? t.noMatch : t.empty}
        rowSummary={(r) => r.code}
      />
    </Stack>
  );
}
