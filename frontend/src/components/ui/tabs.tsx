import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '../../lib/utils';
import { useSlidingIndicator } from '../../lib/use-sliding-indicator';

// Segmented tabs: a card-coloured track holding the triggers; the active
// tab sits on a filled primary pill that glides from tab to tab. `variant="plain"` drops the track (vertical
// navs style their own triggers).
export const Tabs = TabsPrimitive.Root;

export const tabsListClass =
  'inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-xl border border-[color:var(--card-border)] bg-card p-1 shadow-card';
export const tabsTriggerClass =
  'relative inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3.5 text-[13px] font-semibold text-muted-foreground transition-[color,background-color,box-shadow] duration-200 hover:text-foreground disabled:pointer-events-none disabled:opacity-45 data-[state=active]:text-foreground';

// Vertical navs (Settings, narrative sections) use the same track and pill,
// stacked: the track is full width and each tab reads left-aligned.
export const tabsVerticalListClass =
  'flex h-auto w-full min-w-0 flex-col items-stretch gap-1.5 rounded-2xl border border-[color:var(--card-border)] bg-card p-card shadow-card';
export const tabsVerticalTriggerClass = 'group h-10 w-full justify-start gap-2.5 px-3.5 text-left';

export const TabsList = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & { variant?: 'track' | 'vertical' | 'plain' }
>(({ className, variant = 'track', children, ...props }, ref) => {
  // One pill glides to the active tab; the tabs themselves have no fill.
  const slide = useSlidingIndicator<HTMLDivElement>(':scope > [role="tab"][data-state="active"]');
  const setRefs = React.useCallback(
    (el: HTMLDivElement | null) => {
      slide(el);
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [slide, ref],
  );
  return (
    <TabsPrimitive.List
      ref={setRefs}
      className={cn('relative isolate', variant === 'track' ? tabsListClass : variant === 'vertical' ? tabsVerticalListClass : 'flex', className)}
      {...props}
    >
      <span data-slide={variant} aria-hidden="true" />
      {children}
    </TabsPrimitive.List>
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger ref={ref} className={cn(tabsTriggerClass, className)} {...props} />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('mt-[var(--section-gap)] data-[state=inactive]:hidden', className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;
