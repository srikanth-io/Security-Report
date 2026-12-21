import { X, Check } from '../../components/icons';
// Import test cases dialog (screen 09, "Import test cases"): a CSV or Excel
// "Save as CSV" sheet with code, test case, phase, OWASP and result columns.
// Headers are matched loosely, so the 162-case sheet or this app's own export
// both load. Nothing is written until Import.
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { ApiError, api } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { parseCsv, unguard } from '../../lib/transfer';
import { useToast } from '../../providers/toast.provider';
import { Button } from '../../components/ui/button';
import { Select } from '../../components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { FileDrop } from '../../components/file-drop';
import { Field, Muted } from '../../components/page';

const t = ui.engagement.coverageTransfer;
type Result = 'pass' | 'fail' | 'not-tested' | 'n/a';
type Row = { code: string; title: string; phase?: string; owaspRef?: string; result?: Result };

const HEADERS: Record<keyof Row, RegExp> = {
  code: /^(code|id|test ?id|tc ?id|case ?id|ref)$/i,
  title: /^(test ?case|title|name|description|test|check)$/i,
  phase: /^(phase|category|section|area)$/i,
  owaspRef: /^(owasp|owasp ?ref|owasp ?category|mapping)$/i,
  result: /^(result|status|outcome)$/i,
};

function normResult(v: string): Result | undefined {
  const s = v.trim().toLowerCase();
  if (!s) return undefined;
  if (/^(pass|passed|ok|secure)$/.test(s)) return 'pass';
  if (/^(fail|failed|vulnerable|vuln)$/.test(s)) return 'fail';
  if (/^(n\/?a|not applicable|na)$/.test(s)) return 'n/a';
  if (/^(not[ -]?tested|pending|todo|-)$/.test(s)) return 'not-tested';
  return undefined;
}

function readRows(text: string): { rows: Row[]; missing: string[]; bad: number } {
  const grid = parseCsv(text);
  if (!grid.length) return { rows: [], missing: ['code', 'title'], bad: 0 };
  const head = grid[0].map((h) => h.trim());
  const col = Object.fromEntries(
    (Object.keys(HEADERS) as Array<keyof Row>).map((k) => [k, head.findIndex((h) => HEADERS[k].test(h))]),
  ) as Record<keyof Row, number>;
  const missing = (['code', 'title'] as const).filter((k) => col[k] < 0);
  if (missing.length) return { rows: [], missing: [...missing], bad: 0 };
  let bad = 0;
  const rows: Row[] = [];
  for (const r of grid.slice(1)) {
    const get = (k: keyof Row) => (col[k] >= 0 ? unguard((r[col[k]] ?? '').trim()) : '');
    const code = get('code').slice(0, 40);
    const title = get('title').slice(0, 200);
    if (!code || !title) {
      bad++;
      continue;
    }
    rows.push({
      code,
      title,
      phase: get('phase').slice(0, 120) || undefined,
      owaspRef: get('owaspRef').slice(0, 40) || undefined,
      result: normResult(get('result')),
    });
  }
  return { rows: rows.slice(0, 2000), missing: [], bad };
}

export function TestCaseImportDialog({
  engagementId,
  open,
  onOpenChange,
}: {
  engagementId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [parsed, setParsed] = useState<ReturnType<typeof readRows> | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mode, setMode] = useState<'skip' | 'update'>('skip');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setParsed(null);
    setFileName(null);
  };

  const read = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFileName(f.name);
    setParsed(readRows(await f.text()));
  };

  const sample = useMemo(() => parsed?.rows.slice(0, 6) ?? [], [parsed]);

  const run = async () => {
    if (!parsed?.rows.length) return;
    setBusy(true);
    try {
      const res = await api.post<{ created: number; updated: number; skipped: number; unmatchedPhase: number }>(
        `/engagements/${engagementId}/importTestCases`,
        { rows: parsed.rows, mode },
      );
      toast.success(t.importDone(res.created, res.updated, res.skipped), res.unmatchedPhase ? t.unmatchedPhase(res.unmatchedPhase) : undefined);
      qc.invalidateQueries({ queryKey: ['test-cases', engagementId] });
      onOpenChange(false);
      reset();
    } catch (e) {
      toast.error(t.importFailed, codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{t.importTitle}</DialogTitle>
          <DialogDescription>{t.importDescription}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <FileDrop onFiles={read} accept=".csv,.txt,.tsv" typesLabel="CSV" sizeLabel="5 MB" multiple={false} paste={false} size="sm" />
          {parsed && (
            <div className="m-fade-in flex flex-col gap-2 rounded-xl bg-muted p-3 text-sm" aria-live="polite">
              {parsed.missing.length ? (
                <span className="text-sev-critical">{t.missingColumns(parsed.missing.join(', '))}</span>
              ) : (
                <>
                  <span className="font-medium">{t.parsed(parsed.rows.length, fileName ?? '')}</span>
                  {parsed.bad > 0 && <Muted className="text-[13px]">{t.badRows(parsed.bad)}</Muted>}
                  <ul className="m-0 list-none p-0 text-[13px] text-muted-foreground">
                    {sample.map((r) => (
                      <li key={r.code} className="truncate">
                        <span className="font-mono">{r.code}</span> · {r.title}
                        {r.phase && ` · ${r.phase}`}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
          <Field label={t.mode} htmlFor="tc-mode">
            <Select id="tc-mode" value={mode} onChange={(e) => setMode(e.target.value as 'skip' | 'update')}>
              <option value="skip">{t.modes.skip}</option>
              <option value="update">{t.modes.update}</option>
            </Select>
          </Field>
          <Muted className="text-[13px]">{t.columnsHint}</Muted>
        </div>
        <DialogFooter>
          <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            <X aria-hidden="true" />
          </Button>
          <Button size="icon" aria-label={t.importSubmit(parsed?.rows.length ?? 0)} onClick={run} disabled={!parsed?.rows.length || busy}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
