import * as React from 'react';
import { cn } from '../../lib/utils';

// Checkbox and radio (LC08, LC09): native 16px controls tinted with the
// accent, label to the right. `label` is required so no box is unlabeled;
// pass `hideLabel` for table-row checkboxes, where it becomes the aria-label.
type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: string;
  hideLabel?: boolean;
  type?: 'checkbox' | 'radio';
};

export const Checkbox = React.forwardRef<HTMLInputElement, Props>(
  ({ className, label, hideLabel, id, type = 'checkbox', ...props }, ref) => {
    const auto = React.useId();
    const inputId = id ?? auto;
    const input = (
      <input
        ref={ref}
        id={inputId}
        type={type}
        aria-label={hideLabel ? label : undefined}
        className={cn('m-0 h-4 w-4 shrink-0 accent-[rgb(var(--pri))]', hideLabel && className)}
        {...props}
      />
    );
    if (hideLabel) return input;
    return (
      <div className={cn('flex items-center gap-2', className)}>
        {input}
        <label htmlFor={inputId} className="text-sm">
          {label}
        </label>
      </div>
    );
  },
);
Checkbox.displayName = 'Checkbox';
