import { ListChecks, X, Plus, Check } from '../../components/icons';
// Import findings from scanner output (Burp issues XML, nuclei JSONL, nmap
// XML with vuln scripts). Step 1 parses the file on the server and lists the
// candidates; step 2 creates the kept ones as Potential findings in the
// draft round. Nothing is written until the tester presses Import.
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { ApiError, api } from '../../lib/api';
import { cn, codeToText } from '../../lib/utils';
import { useToast } from '../../providers/toast.provider';
import { Button } from '../../components/ui/button';
import { Select } from '../../components/ui/select';
import { Checkbox } from '../../components/ui/checkbox';
import { Badge, type Tone } from '../../components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { FileDrop } from '../../components/file-drop';
import { Field, Mono, Muted } from '../../components/page';

const t = ui.engagement.scanImport;
const FORMATS = ['burp-xml', 'nuclei-jsonl', 'nmap-xml'] as const;
type Format = (typeof FORMATS)[number];
type ScannerSev = 'critical' | 'high' | 'medium' | 'low' | 'info';

type Candidate = {
  key: string;
  source: 'burp' | 'nuclei' | 'nmap';
  title: string;
  scannerSeverity: ScannerSev;
  confidence?: string;
  affectedAsset?: string;
  instances: string[];
  description: string[];
  impact: string[];
  remediation: string[];
  references: string[];
  cweIds: string[];
  cvssVector?: string;
  stepCommand?: string;
  existingCode: string | null;
  scored: boolean;
};

const SEV_TONE: Record<ScannerSev, Tone> = { critical: 'crit', high: 'high', medium: 'med', low: 'low', info: 'neutral' };
const errText = (e: unknown) => codeToText(e instanceof ApiError ? e.code : null, ui.common.state.genericError);
// The API caps JSON bodies at 512 KB; send the kept candidates in batches.
const BATCH_BYTES = 400_000;

function batches(list: Array<Omit<Candidate, 'existingCode' | 'scored'>>) {
  const out: (typeof list)[] = [];
  let cur: typeof list = [];
  let size = 0;
  for (const c of list) {
    const n = JSON.stringify(c).length;
    if (cur.length && size + n > BATCH_BYTES) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(c);
    size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}

export function ScanImportDialog({
  open,
  onOpenChange,
  engagementId,
  roundId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  engagementId: string;
  roundId: string;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [format, setFormat] = useState<Format>('burp-xml');
  const [parsing, setParsing] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);

  const reset = () => {
    setCandidates(null);
    setKept(new Set());
  };

  const parse = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setParsing(file.name);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('format', format);
      const res = await api.upload<{ candidates: Candidate[] }>(`/rounds/${roundId}/previewScanImport`, fd);
      setCandidates(res.candidates);
      // Keep everything except informational matches and duplicates of an existing finding.
      setKept(new Set(res.candidates.filter((c) => c.scannerSeverity !== 'info' && !c.existingCode).map((c) => c.key)));
    } catch (e) {
      toast.error(t.parseFailed, errText(e));
    } finally {
      setParsing(null);
    }
  };

  const chosen = useMemo(() => (candidates ?? []).filter((c) => kept.has(c.key)), [candidates, kept]);

  const run = async () => {
    setImporting(true);
    let created = 0;
    try {
      for (const batch of batches(chosen.map(({ existingCode: _e, scored: _s, ...c }) => c))) {
        const res = await api.post<{ created: Array<{ code: string }> }>(`/rounds/${roundId}/importScanFindings`, { candidates: batch });
        created += res.created.length;
      }
      toast.success(t.done(created));
      onOpenChange(false);
      reset();
    } catch (e) {
      toast.error(t.importFailed(created), errText(e));
    } finally {
      setImporting(false);
      if (created) {
        qc.invalidateQueries({ queryKey: ['findings', engagementId] });
        qc.invalidateQueries({ queryKey: ['engagement', engagementId] });
      }
    }
  };

  const toggle = (key: string) =>
    setKept((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  const all = candidates?.length ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (importing) return;
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-[860px]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        {!candidates ? (
          <div className="flex flex-col gap-4">
            <Field label={t.format} htmlFor="scan-format" hint={t.formatHint[format]}>
              <Select id="scan-format" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                {FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {t.formats[f]}
                  </option>
                ))}
              </Select>
            </Field>
            <FileDrop
              onFiles={parse}
              accept=".xml,.json,.jsonl,.txt"
              typesLabel="XML, JSON, JSONL"
              sizeLabel="50 MB"
              uploadingName={parsing}
              multiple={false}
              paste={false}
            />
          </div>
        ) : (
          <div className="flex min-h-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <span className="font-medium">{t.selected(chosen.length, all)}</span>
              <Button aria-label={t.selectAll} variant="ghost" size="icon-sm" onClick={() => setKept(new Set(candidates.map((c) => c.key)))}>
                <ListChecks aria-hidden="true" />
              </Button>
              <Button aria-label={t.selectNone} variant="ghost" size="icon-sm" onClick={() => setKept(new Set())}>
                <X aria-hidden="true" />
              </Button>
              <div className="flex-1" />
              <Button aria-label={t.another} variant="outline" size="icon-sm" onClick={reset}>
                <Plus aria-hidden="true" />
              </Button>
            </div>
            <ul className="m-stagger m-0 flex max-h-[52vh] list-none flex-col gap-2 overflow-y-auto p-0 pr-1">
              {candidates.map((c) => (
                <li
                  key={c.key}
                  className={cn(
                    'flex gap-3 rounded-xl border border-input p-3 transition-opacity',
                    !kept.has(c.key) && 'opacity-60',
                  )}
                >
                  <Checkbox hideLabel label={t.keep(c.title)} checked={kept.has(c.key)} onChange={() => toggle(c.key)} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{c.title}</span>
                      <Badge tone={SEV_TONE[c.scannerSeverity]}>{t.severity[c.scannerSeverity]}</Badge>
                      {c.existingCode && <Badge tone="pur">{t.exists(c.existingCode)}</Badge>}
                    </div>
                    <Muted className="block truncate text-[13px]">
                      {t.sources[c.source]}
                      {c.confidence && ` · ${t.confidence(c.confidence)}`}
                      {c.instances.length > 0 && ` · ${t.locations(c.instances.length)}`}
                      {c.cweIds.length > 0 && ` · ${c.cweIds.join(', ')}`}
                    </Muted>
                    {c.affectedAsset && <Mono className="block truncate text-[12px] text-muted-foreground">{c.affectedAsset}</Mono>}
                    {!c.scored && <span className="text-[12px] text-sev-medium">{t.unscored}</span>}
                  </div>
                </li>
              ))}
            </ul>
            <p className="m-0 text-[13px] text-muted-foreground">{t.afterNote}</p>
          </div>
        )}

        <DialogFooter>
          <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={() => onOpenChange(false)} disabled={importing}>
            <X aria-hidden="true" />
          </Button>
          {candidates && (
            <Button size="icon" aria-label={t.submit(chosen.length)} onClick={run} disabled={!chosen.length || importing}>
              <Check aria-hidden="true" />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
