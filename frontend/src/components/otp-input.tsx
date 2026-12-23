import { useRef } from 'react';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';

// One-time code input (LC49): six digits, auto-advance, backspace steps
// back, paste fills all. Used for sign-in and for turning two-factor on.
const t = ui.common.auth.twoFactor;

export function OtpInput({
  value,
  onChange,
  onComplete,
  autoFocus,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  function commit(next: string, focus: number) {
    const clean = next.replace(/\D/g, '').slice(0, 6);
    onChange(clean);
    refs.current[Math.min(focus, 5)]?.focus();
    if (clean.length === 6) onComplete?.(clean);
  }

  return (
    <div role="group" aria-label={t.group} className="flex gap-2 max-sm:gap-1.5">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          aria-label={t.digit(i + 1)}
          aria-invalid={invalid || undefined}
          autoFocus={autoFocus && i === 0}
          value={d}
          onChange={(e) => {
            const ch = e.target.value.replace(/\D/g, '').slice(-1);
            if (!ch) return;
            commit(value.slice(0, i) + ch + value.slice(i + 1), i + 1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace') {
              e.preventDefault();
              if (value[i]) commit(value.slice(0, i) + value.slice(i + 1), i);
              else if (i > 0) commit(value.slice(0, i - 1) + value.slice(i), i - 1);
            } else if (e.key === 'ArrowLeft') refs.current[i - 1]?.focus();
            else if (e.key === 'ArrowRight') refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData('text');
            commit(text, text.replace(/\D/g, '').length);
          }}
          className={cn(
            'h-14 w-12 min-w-0 rounded-xl max-sm:w-full max-sm:flex-1 border-2 border-input bg-card text-center font-mono text-[22px] font-semibold text-foreground outline-none focus:border-primary',
            invalid && 'border-destructive',
          )}
        />
      ))}
    </div>
  );
}
