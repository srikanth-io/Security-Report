import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '../../lib/utils';

// Tooltip (LC15): inverted chip, 12px text.
export const TooltipProvider = TooltipPrimitive.Provider;

export function Tooltip({
  label,
  children,
  className,
}: {
  label: React.ReactNode;
  children: React.ReactElement;
  /** Extra classes for the wrapper, e.g. flex-1 when the child must stretch in a flex row. */
  className?: string;
}) {
  // Show only when the user means it: the pointer really moved over the
  // control, or it holds keyboard focus (:focus-visible). Radix would also
  // open on any focus, so a menu, sheet or dialog handing focus back to its
  // trigger, or a row's actions appearing under a still pointer, would pop
  // the tooltip unasked.
  const [open, setOpen] = React.useState(false);
  const hovering = React.useRef(false);
  if (!label) return children;
  const onOpenChange = (next: boolean) => {
    if (!next) return setOpen(false);
    const active = document.activeElement;
    const keyboard = !!active && active !== document.body && active.matches(':focus-visible');
    if (hovering.current || keyboard) setOpen(true);
  };
  return (
    <TooltipPrimitive.Root delayDuration={200} open={open} onOpenChange={onOpenChange}>
      {/* span wrapper so disabled buttons still show their reason */}
      <TooltipPrimitive.Trigger asChild>
        <span
          className={cn('inline-flex', className)}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' || e.pointerType === 'pen') hovering.current = true;
          }}
          onPointerLeave={() => {
            hovering.current = false;
          }}
        >
          {children}
        </span>
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          sideOffset={6}
          data-motion="pop"
          className="z-[70] rounded-lg bg-foreground px-[9px] py-[5px] text-xs text-background"
        >
          {label}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
