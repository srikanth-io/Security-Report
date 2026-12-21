import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';

// Tooltip (LC15): inverted chip, 12px text.
export const TooltipProvider = TooltipPrimitive.Provider;

export function Tooltip({ label, children }: { label: React.ReactNode; children: React.ReactElement }) {
  if (!label) return children;
  return (
    <TooltipPrimitive.Root delayDuration={200}>
      {/* span wrapper so disabled buttons still show their reason */}
      <TooltipPrimitive.Trigger asChild>
        <span className="inline-flex">{children}</span>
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
