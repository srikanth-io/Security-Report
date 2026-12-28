import * as React from 'react';
import { cn } from '../../lib/utils';
import { controlClass } from './input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 3, style, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      // Grows with its text from `rows` lines up to most of the screen, then scrolls.
      style={{ minHeight: `calc(${rows}lh + 1.5rem + 2px)`, ...style }}
      className={cn(controlClass, 'max-h-[70dvh] resize-y py-3 leading-normal [field-sizing:content]', className)}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';
