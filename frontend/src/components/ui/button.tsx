import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';
import { MathLoader } from '../math-loader';
import { REVEAL_GROUP, RevealText } from './reveal-text';

// Button (LC01). 40px default, 34px small, 10px radius, 600 weight.
// `loading` swaps the leading icon for the wave loader and disables the button.
const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border font-semibold transition-[color,background-color,border-color,box-shadow,transform] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // Midway between white and off-white (dark: page and card), with the same thin light border
        // as cards and inputs (user decision 2026-12-29). Flat, no ring.
        default: 'border-border bg-raised text-foreground hover:bg-raised-hover',
        secondary: 'border-border bg-raised text-foreground hover:bg-raised-hover',
        outline: 'border-border bg-raised text-foreground hover:bg-raised-hover',
        ghost: 'border-transparent bg-transparent text-foreground hover:bg-hover',
        // Delete: the same off-white hover as every button (user decision 2026-12-29).
        destructive: 'border-transparent bg-transparent text-foreground hover:bg-raised-hover',
        // Inside an input field only (show password): the field is the box.
        bare: 'border-transparent bg-transparent text-muted-foreground hover:bg-hover hover:text-foreground',
        link: 'h-auto min-h-6 border-transparent p-0 text-[13px] font-medium text-foreground underline underline-offset-4',
      },
      size: {
        default: 'h-10 px-[18px] text-sm',
        sm: 'h-[34px] px-3.5 text-[13px]',
        lg: 'h-11 px-6 text-[15px]',
        icon: 'h-10 w-10 px-0',
        'icon-sm': 'h-[34px] w-[34px] px-0',
      },
    },
    // Every icon-only button is the same box as the back button, whatever its
    // variant (user decision 2026-12-29).
    compoundVariants: [
      { variant: 'ghost', size: ['icon', 'icon-sm'], class: 'border-border bg-raised hover:bg-raised-hover' },
      { variant: 'destructive', size: ['icon', 'icon-sm'], class: 'border-border bg-raised' },
    ],
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  /** Icon-only buttons: the text that opens beside the icon on hover or
   * keyboard focus. Defaults to `aria-label`; `false` keeps the icon alone. */
  label?: React.ReactNode;
}

// Icon-only buttons name themselves on hover: the icon alone at rest; on
// hover or keyboard focus their name opens beside the icon OVER the content
// around it, and the button keeps its size, so nothing next to it moves or
// re-wraps (user decision 2026-12-28; see reveal-text.tsx). No hover lift on
// these: the name is the response.
const REVEAL_SIZE: Record<string, string> = {
  icon: 'w-max min-w-10 px-3',
  'icon-sm': 'w-max min-w-[34px] px-[9px]',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, type, label, ...props }, ref) => {
    if (asChild && import.meta.env.DEV && loading) {
      // asChild forwards styles to an arbitrary element (usually a Link or <a>),
      // which has no `disabled` or loader slot — so the busy UI can't render.
      // eslint-disable-next-line no-console
      console.warn(
        '[Button] `loading` is ignored when `asChild` is set — no loader or disabled state will render on the child. Render a plain Button for loading state, or handle it inside the child element.',
      );
    }

    const iconOnly = size === 'icon' || size === 'icon-sm';
    // With `asChild` the name may be on the link itself.
    const child = asChild && React.isValidElement<{ 'aria-label'?: string; children?: React.ReactNode }>(children) ? children : undefined;
    const name = props['aria-label'] ?? child?.props['aria-label'];
    const text = iconOnly && label !== false ? (label ?? name) : undefined;
    const reveal = text != null && text !== '';

    const classes = reveal
      ? cn(buttonVariants({ variant, size }), REVEAL_SIZE[size as string], REVEAL_GROUP, 'gap-0 disabled:pointer-events-auto disabled:cursor-not-allowed', className)
      : cn(buttonVariants({ variant, size, className }));
    const mark = reveal ? { 'data-reveal': '' } : {};

    return asChild ? (
      // asChild forwards styles to an arbitrary element (usually a Link or <a>).
      // Forward aria-busy / aria-disabled so screen readers still get the state.
      <Slot className={classes} ref={ref} aria-busy={loading || undefined} aria-disabled={disabled || loading || undefined} {...mark} {...props}>
        {reveal && child
          ? React.cloneElement(child, undefined, <>{child.props.children}<RevealText>{text}</RevealText></>)
          : children}
      </Slot>
    ) : (
      <button
        type={type ?? 'button'}
        className={classes}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...mark}
        {...props}
      >
        {loading && <MathLoader size={16} />}
        {/* Icon-only: the loader takes the icon's place. */}
        {!(loading && iconOnly) && children}
        {reveal && <RevealText>{text}</RevealText>}
      </button>
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
