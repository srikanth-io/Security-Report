import * as React from 'react';
import { cn } from '../../lib/utils';
import { controlClass } from './input';

// Native <select> styled as the shared control (LC05). The reference uses
// the platform listbox for every select; lists in this app stay short.
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(controlClass, 'h-10', className)} {...props}>
      {children}
    </select>
  ),
);
Select.displayName = 'Select';
