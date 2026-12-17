import * as React from 'react';
import { cn } from '../../lib/utils';

// Plain native <select> wrapped to match Input styling. For long or searchable
// lists a Radix Select would be nicer; keeping this simple for the first slice
// since Clients and the New engagement wizard only pick from <30 items.
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';
