import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';
import { WaveLoader } from '../math-loader';

// Button (LC01). 40px default, 34px small, 10px radius, 600 weight.
// `loading` swaps the leading icon for the wave loader and disables the button.
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
        secondary: 'border-muted bg-muted text-foreground hover:bg-accent',
        outline: 'border-input bg-card text-foreground hover:bg-muted',
        ghost: 'border-transparent bg-transparent text-foreground hover:bg-muted',
        destructive: 'border-destructive bg-destructive text-white hover:bg-destructive/90',
        link: 'h-auto border-transparent p-0 text-[13px] font-medium text-foreground underline underline-offset-4',
      },
      size: {
        default: 'h-10 px-[18px] text-sm',
        sm: 'h-[34px] px-3.5 text-[13px]',
        lg: 'h-10 px-[18px] text-sm',
        icon: 'h-10 w-10 px-0',
        'icon-sm': 'h-[34px] w-[34px] px-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, type, ...props }, ref) => {
    if (asChild) {
      // asChild forwards styles to an arbitrary element (usually a Link or <a>),
      // which has no `disabled` or loader slot — so the busy UI can't render.
      // Forward aria-busy / aria-disabled so screen readers still get the state,
      // and warn in dev if the combo is used, so the trap is visible.
      if (import.meta.env.DEV && loading) {
        // eslint-disable-next-line no-console
        console.warn(
          '[Button] `loading` is ignored when `asChild` is set — no loader or disabled state will render on the child. Render a plain Button for loading state, or handle it inside the child element.',
        );
      }
      return (
        <Slot
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          aria-busy={loading || undefined}
          aria-disabled={disabled || loading || undefined}
          {...props}
        >
          {children}
        </Slot>
      );
    }
    return (
      <button
        type={type ?? 'button'}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && <WaveLoader size="sm" />}
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
