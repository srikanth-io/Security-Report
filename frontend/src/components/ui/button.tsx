import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';
import { MathLoader } from '../math-loader';
import { Tooltip } from './tooltip';

// Button (LC01). 40px default, 34px small, 10px radius, 600 weight.
// `loading` swaps the leading icon for the wave loader and disables the button.
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-px active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // Pale fills, never solid dark (user decision 2026-12-22): a tint of the
        // colour with text in the full colour.
        default: 'border-transparent bg-primary/[0.09] text-foreground hover:bg-primary/[0.15]',
        secondary: 'border-muted bg-muted text-foreground hover:bg-accent',
        outline: 'border-input bg-card text-foreground hover:bg-muted',
        ghost: 'border-transparent bg-transparent text-foreground hover:bg-muted',
        // Delete: red icon/text, no background; a pale red tint on hover.
        destructive: 'border-transparent bg-transparent text-destructive hover:bg-destructive/10',
        link: 'h-auto min-h-6 border-transparent p-0 text-[13px] font-medium text-foreground underline underline-offset-4',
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
  /** Styled tooltip text. Defaults to `title`, or `aria-label` on icon-only buttons. */
  tooltip?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, type, tooltip, title, ...props }, ref) => {
    if (asChild && import.meta.env.DEV && loading) {
      // asChild forwards styles to an arbitrary element (usually a Link or <a>),
      // which has no `disabled` or loader slot — so the busy UI can't render.
      // eslint-disable-next-line no-console
      console.warn(
        '[Button] `loading` is ignored when `asChild` is set — no loader or disabled state will render on the child. Render a plain Button for loading state, or handle it inside the child element.',
      );
    }

    // Every icon-only button gets a styled tooltip, so its meaning is visible
    // on hover. The native title is replaced by the styled one, not duplicated.
    const iconOnly = size === 'icon' || size === 'icon-sm';
    const tip = tooltip ?? title ?? (iconOnly ? (props['aria-label'] as string | undefined) : undefined);

    const node = asChild ? (
      // asChild forwards styles to an arbitrary element (usually a Link or <a>).
      // Forward aria-busy / aria-disabled so screen readers still get the state.
      <Slot
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        aria-busy={loading || undefined}
        aria-disabled={disabled || loading || undefined}
        {...props}
      >
        {children}
      </Slot>
    ) : (
      <button
        type={type ?? 'button'}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && <MathLoader size={16} />}
        {/* Icon-only: the loader takes the icon's place. */}
        {!(loading && iconOnly) && children}
      </button>
    );

    return tip ? <Tooltip label={tip}>{node}</Tooltip> : node;
  },
);
Button.displayName = 'Button';

export { buttonVariants };
