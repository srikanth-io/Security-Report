import * as React from 'react';
import * as CollapsiblePrimitive from '@radix-ui/react-collapsible';

// Collapsible: one section that opens and closes from its own trigger, for
// optional detail such as an advanced editor. Content animates its height
// open and closed (data-motion="collapsible" in styles/motion.css).
export const Collapsible = CollapsiblePrimitive.Root;
export const CollapsibleTrigger = CollapsiblePrimitive.Trigger;

export const CollapsibleContent = React.forwardRef<
  React.ElementRef<typeof CollapsiblePrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof CollapsiblePrimitive.Content>
>((props, ref) => <CollapsiblePrimitive.Content ref={ref} data-motion="collapsible" {...props} />);
CollapsibleContent.displayName = 'CollapsibleContent';
