import { Check } from '../icons';
import { useState } from 'react';
import { ui } from '@security-report/content';
import type { FindingListItem } from '../../lib/types';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { SearchInput } from '../ui/search-input';
import { Checkbox } from '../ui/checkbox';

/** Dialog that links findings (to a roadmap action or another finding): search, then tick. */
export function FindingPicker({
  open,
  title,
  findings,
  selected,
  onToggle,
  onClose,
}: {
  open: boolean;
  /** Defaults to the roadmap wording. */
  title?: string;
  findings: FindingListItem[];
  selected: string[];
  onToggle: (id: string) => void;
  onClose: () => void;
}) {
  const t = ui.finding.roadmap.picker;
  const [search, setSearch] = useState('');
  const s = search.trim().toLowerCase();
  const filtered = findings.filter(
    (f) => !s || f.code.toLowerCase().includes(s) || f.title.toLowerCase().includes(s),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setSearch('');
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title ?? t.title}</DialogTitle>
          <DialogDescription>{t.selected(selected.length)}</DialogDescription>
        </DialogHeader>
        <SearchInput
          aria-label={t.search}
          placeholder={t.search}
          value={search}
          onSearch={setSearch}
        />
        {filtered.length === 0 ? (
          <div className="py-4 text-center text-[13px] text-muted-foreground">{t.empty}</div>
        ) : (
          <ul className="m-0 flex max-h-[320px] list-none flex-col gap-0.5 overflow-y-auto p-0">
            {filtered.map((f) => (
              <li key={f.id} className="rounded-md px-2 py-2 hover:bg-muted">
                <Checkbox
                  label={`${f.code} · ${f.shortTitle || f.title}`}
                  checked={selected.includes(f.id)}
                  onChange={() => onToggle(f.id)}
                />
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button size="icon" aria-label={t.done}
            onClick={() => {
              setSearch('');
              onClose();
            }}
          >
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
