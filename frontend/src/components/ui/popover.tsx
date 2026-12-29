import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '../../lib/utils';
import { useOpenBelow } from './open-below';

// Popover: a floating card anchored to a trigger, for small contextual panels.
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = 'start', sideOffset = 6, side = 'bottom', ...props }, ref) => {
  // Opens below the trigger: scrolls it up first when the layer would not fit under it.
  const below = useOpenBelow(ref);
  return (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={below}
      align={align}
      sideOffset={sideOffset}
      side={side}
      data-motion="pop"
      className={cn('surface floating z-50 w-72 rounded-xl p-4 text-foreground shadow-lg outline-none', className)}
      {...props}
    />
  </PopoverPrimitive.Portal>
  );
});
PopoverContent.displayName = 'PopoverContent';
