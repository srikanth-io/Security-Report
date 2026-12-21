import * as React from 'react';
import { cn } from '../../lib/utils';

// Shared control surface: white card fill with a visible grey border so the
// field reads against the page background, 12px radius, 2px accent focus ring, red border when aria-invalid.
export const controlClass =
  'w-full rounded-lg border border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-destructive';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, mono, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(controlClass, 'h-10', mono && 'font-mono text-[13px]', className)}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
