import { Plus, Trash2 } from './icons';
import { ui } from '@vapt/content';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';

/**
 * Editor for a string[] field (description, impact). Each entry becomes a
 * paragraph in the printed report. Add / remove / edit only; the order is
 * add-order and matches the PDF.
 */
export function ArrayEditor({
  value,
  onChange,
  disabled,
  placeholder,
  minRows = 2,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
  minRows?: number;
}) {
  const t = ui.finding.arrayEditor;
  const rows = value.length ? value : [''];
  function update(i: number, next: string) {
    const list = [...rows];
    list[i] = next;
    onChange(list);
  }
  function add() {
    onChange([...rows, '']);
  }
  function remove(i: number) {
    const list = rows.filter((_, j) => j !== i);
    onChange(list.length ? list : ['']);
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {rows.map((text, i) => (
        <div key={i} className="flex items-start gap-2">
          <Textarea
            aria-label={t.item(i + 1)}
            value={text}
            onChange={(e) => update(i, e.target.value)}
            placeholder={placeholder}
            disabled={disabled}
            rows={minRows}
          />
          {!disabled && rows.length > 1 && (
            <Button variant="ghost" size="icon-sm" aria-label={t.remove(i + 1)} label={ui.common.actions.delete} onClick={() => remove(i)}>
              <Trash2 aria-hidden="true" />
            </Button>
          )}
        </div>
      ))}
      {!disabled && (
        <div>
          <Button aria-label={t.add} variant="outline" size="icon-sm" onClick={add}>
            <Plus aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
