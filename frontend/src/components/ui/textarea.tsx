import * as React from 'react';
import { cn } from '../../lib/utils';
import { controlClass } from './input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 3, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(controlClass, 'resize-y py-3 leading-normal', className)}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';
