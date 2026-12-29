import { useRef } from 'react';
import { useToast } from '../providers/toast.provider';
import { Copy } from './icons';
import { Button } from './ui/button';
import { Input } from './ui/input';

/** A read-only value with a copy button. */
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
  const field = useRef<HTMLInputElement>(null);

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
    <div className="flex items-center gap-2">
      <Input ref={field} id={id} mono readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} />
      <Button size="icon" aria-label={copyLabel} onClick={() => void copy()}>
        <Copy aria-hidden="true" />
      </Button>
    </div>
  );
}
