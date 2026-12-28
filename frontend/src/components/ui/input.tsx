import * as React from 'react';
import { ui } from '@vapt/content';
import { X } from '../icons';
import { cn } from '../../lib/utils';
import { RevealText } from './reveal-text';

// Shared control surface: white card fill with a visible grey border so the
// field reads against the page background, 12px radius, 2px accent focus ring, red border when aria-invalid.
export const controlClass =
  'w-full rounded-lg border border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-destructive';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean;
  /** Shows a clear (×) button at the right end while the field has text; called when it is pressed. */
  onClear?: () => void;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, mono, onClear, ...props }, ref) => {
    const inner = React.useRef<HTMLInputElement | null>(null);
    const field = (
      <input
        type={type}
        ref={(el) => {
          inner.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        className={cn(controlClass, 'h-10', mono && 'font-mono text-[13px]', onClear && 'pr-9', className)}
        {...props}
      />
    );
    if (!onClear) return field;
    const filled = String(props.value ?? '') !== '';
    return (
      <div className="relative w-full min-w-0">
        {field}
        {filled && !props.disabled && !props.readOnly && (
          <button
            type="button"
            aria-label={ui.common.dates.clear}
            data-reveal=""
            onClick={() => {
              onClear();
              inner.current?.focus();
            }}
            className="group/rv m-fade-in absolute right-2 top-1/2 inline-flex h-6 min-w-6 -translate-y-1/2 items-center justify-center rounded-md px-[5px] text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
            <RevealText textClassName="pl-1">{ui.common.dates.clear}</RevealText>
          </button>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';
