import * as React from 'react';
import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group';
import { cn } from '../../lib/utils';
import { useSlidingIndicator } from '../../lib/use-sliding-indicator';

// Toggle group: a row of mutually exclusive (or multi) segmented buttons,
// for view switches such as "Severity | Trend".
export const ToggleGroup = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root>
>(({ className, children, ...props }, ref) => {
  const slide = useSlidingIndicator<HTMLDivElement>(':scope > [data-state="on"]');
  const setRefs = React.useCallback(
    (el: HTMLDivElement | null) => {
      slide(el);
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [slide, ref],
  );
  return (
    <ToggleGroupPrimitive.Root ref={setRefs} className={cn('relative isolate inline-flex items-center gap-1 rounded-lg bg-muted p-1', className)} {...props}>
      <span data-slide="toggle" aria-hidden="true" />
      {children}
    </ToggleGroupPrimitive.Root>
  );
});
ToggleGroup.displayName = 'ToggleGroup';

export const ToggleGroupItem = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item>
>(({ className, ...props }, ref) => (
  <ToggleGroupPrimitive.Item
    ref={ref}
    className={cn(
      'inline-flex h-8 items-center justify-center rounded-md px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=on]:text-foreground',
      className,
    )}
    {...props}
  />
));
ToggleGroupItem.displayName = 'ToggleGroupItem';
