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
  if (!label) return children;
  return (
    <TooltipPrimitive.Root delayDuration={200}>
      {/* span wrapper so disabled buttons still show their reason */}
      <TooltipPrimitive.Trigger asChild>
        <span className={cn('inline-flex', className)}>{children}</span>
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
