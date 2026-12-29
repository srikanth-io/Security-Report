import { useRef, type FocusEvent } from 'react';
import { useToast } from '../providers/toast.provider';
import { Copy } from './icons';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';

/** A read-only value with a copy button. Text of several lines gets a text area. */
export function CopyField({
  id,
  value,
  label,
  copyLabel,
  copied,
}: {
  id?: string;
  value: string;
  /** Names the field where no visible label does. */
  label?: string;
  copyLabel: string;
  copied: string;
}) {
  const toast = useToast();
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const shared = { ref: field, id, readOnly: true, 'aria-label': label, value, onFocus: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => e.target.select() };

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(copied);
    } catch {
      // Clipboard blocked: select it, so Ctrl+C works.
      field.current?.select();
    }
  }

  return (
    <div className="flex items-start gap-2">
      {value.includes('\n') ? <Textarea {...shared} className="font-mono text-xs" /> : <Input {...shared} mono />}
      <Button size="icon" aria-label={copyLabel} onClick={() => void copy()}>
        <Copy aria-hidden="true" />
      </Button>
    </div>
  );
}
