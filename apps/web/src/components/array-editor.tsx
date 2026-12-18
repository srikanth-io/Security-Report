import { Trash2, Plus } from 'lucide-react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';

/**
 * Editor for a string[] field (description, impact). Each entry becomes a
 * paragraph in the printed report. Keeping the UI simple — add/remove/edit;
 * ordering is add-order and matches the PDF.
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
  const rows = value.length ? value : [''];
  function update(i: number, next: string) {
    const list = [...rows];
    list[i] = next;
    onChange(list);
  }
  function add() { onChange([...rows, '']); }
  function remove(i: number) {
    const list = rows.filter((_, j) => j !== i);
    onChange(list.length ? list : ['']);
  }

  return (
    <div className="space-y-2">
      {rows.map((t, i) => (
        <div key={i} className="flex gap-2">
          <Textarea
            value={t}
            onChange={(e) => update(i, e.target.value)}
            placeholder={placeholder}
            disabled={disabled}
            rows={minRows}
            className="font-sans"
          />
          {!disabled && rows.length > 1 && (
            <Button variant="ghost" size="icon" type="button" onClick={() => remove(i)}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      ))}
      {!disabled && (
        <Button variant="outline" size="sm" type="button" onClick={add}>
          <Plus className="h-3 w-3 mr-1" /> Add paragraph
        </Button>
      )}
    </div>
  );
}
