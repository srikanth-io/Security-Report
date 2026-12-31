// Import a checklist from a CSV (or Excel "Save as CSV") sheet. The rows are
// read in the browser; nothing is saved until Import.
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { ApiError, api } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { CHECKLIST_MAX_ITEMS, cleanItem, readChecklistCsv, type Checklist, type ChecklistCsv } from '../../lib/recon';
import { useToast } from '../../providers/toast.provider';
import { Check } from '../../components/icons';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { FileDrop } from '../../components/file-drop';
import { Field, Muted } from '../../components/page';

const t = ui.recon.checklists.import;
const e = ui.recon.checklists.editor;
const MAX_BYTES = 5 * 1024 * 1024;

/** Why the sheet cannot be imported, or null when it can. */
function problemOf(csv: ChecklistCsv): string | null {
  if (csv.missing.length) return t.missingColumns(csv.missing.map((k) => t.columns[k]).join(', '));
  if (!csv.items.length) return t.noRows;
  if (csv.items.length > CHECKLIST_MAX_ITEMS) return t.tooMany(csv.items.length, CHECKLIST_MAX_ITEMS);
  return null;
}

export function ImportChecklistDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (id: string) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [file, setFile] = useState<{ name: string; csv: ChecklistCsv } | null>(null);
  const [name, setName] = useState('');
  const [framework, setFramework] = useState('');

  const close = () => {
    onOpenChange(false);
    setFile(null);
    setName('');
    setFramework('');
  };

  const read = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (f.size > MAX_BYTES) return toast.error(t.tooLarge);
    try {
      setFile({ name: f.name, csv: readChecklistCsv(await f.text()) });
    } catch {
      return toast.error(t.unreadable);
    }
    setName((n) => n || f.name.replace(/\.[^.]+$/, '').slice(0, 120));
  };

  const save = useMutation({
    mutationFn: (csv: ChecklistCsv) =>
      api.post<Checklist>('/checklists/createChecklist', { name: name.trim(), framework: framework.trim(), items: csv.items.map(cleanItem) }),
    onSuccess: (c) => {
      toast.success(t.done, c.name);
      qc.invalidateQueries({ queryKey: ['checklists'] });
      close();
      onImported(c.id);
    },
    onError: (err) => toast.error(codeToText(err instanceof ApiError ? err.code : null, ui.common.state.genericError)),
  });

  const csv = file?.csv;
  const problem = csv ? problemOf(csv) : null;
  const ready = !!csv && !problem && !!name.trim() && !!framework.trim() && !save.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : !save.isPending && close())}>
      <DialogContent className="max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <FileDrop onFiles={read} accept=".csv,.txt,.tsv" typesLabel="CSV" sizeLabel="5 MB" multiple={false} paste={false} size="sm" disabled={save.isPending} />
          {file && csv && (
            <div className="m-fade-in flex flex-col gap-2 rounded-xl bg-muted p-3 text-sm" aria-live="polite">
              {problem ? (
                <span className="text-sev-critical">{problem}</span>
              ) : (
                <>
                  <span className="font-medium">{t.parsed(csv.items.length, file.name)}</span>
                  {csv.bad > 0 && <Muted className="text-[13px]">{t.badRows(csv.bad)}</Muted>}
                  {csv.repeated > 0 && <Muted className="text-[13px]">{t.repeatedRows(csv.repeated)}</Muted>}
                  {csv.shortened > 0 && <Muted className="text-[13px]">{t.shortenedRows(csv.shortened)}</Muted>}
                  <ul className="m-0 list-none p-0 text-[13px] text-muted-foreground">
                    {csv.items.slice(0, 6).map((it) => (
                      <li key={it.code} className="truncate">
                        <span className="font-mono">{it.code}</span> · {it.title}
                        {it.phase && ` · ${it.phase}`}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
          <Field label={e.name} htmlFor="cl-import-name">
            <Input id="cl-import-name" value={name} onChange={(ev) => setName(ev.target.value)} maxLength={120} />
          </Field>
          <Field label={e.framework} htmlFor="cl-import-framework">
            <Input
              id="cl-import-framework"
              value={framework}
              onChange={(ev) => setFramework(ev.target.value)}
              placeholder={e.frameworkPlaceholder}
              maxLength={80}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button size="icon" aria-label={t.submit(csv?.items.length ?? 0)} onClick={() => csv && save.mutate(csv)} disabled={!ready}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
