import { useEffect, useRef, type ComponentProps } from 'react';
import { Input } from './ui/input';
import { keptText } from '../lib/kept-draft';

/**
 * A text that is saved when the field is left. After a refresh the unsaved
 * text is back with the cursor in it, so leaving the field saves it as usual.
 */
export function KeptInput({
  name,
  value,
  onSave,
  required,
  ...rest
}: Omit<ComponentProps<typeof Input>, 'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'required'> & {
  /** Names the record and the field. */
  name: string;
  /** The stored text. */
  value: string;
  onSave: (next: string) => void;
  /** Left empty, the stored text comes back. */
  required?: boolean;
}) {
  const kept = rest.disabled ? null : keptText.read(name);
  const unsaved = kept !== null && kept !== value;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!unsaved) return;
    // After the click that showed this field, or that click takes the focus back.
    const later = setTimeout(() => input.current?.focus());
    return () => clearTimeout(later);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return (
    <Input
      {...rest}
      // Re-keyed so a server change replaces what is shown.
      key={`${name}:${value}`}
      defaultValue={unsaved ? kept : value}
      ref={input}
      onChange={(e) => keptText.write(name, e.target.value)}
      onBlur={(e) => {
        keptText.forget(name);
        const next = e.target.value.trim();
        if (required && !next) e.target.value = value;
        else if (next !== value) onSave(next);
      }}
    />
  );
}
