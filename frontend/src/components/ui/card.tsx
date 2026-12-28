import * as React from 'react';
import { cn } from '../../lib/utils';
import { CardSlotCtx } from './action-slot';
import { RevealReserve } from './reveal-text';

// Card (LC27). 18px radius, soft shadow in light, 1px border in dark (`.surface`).
// Every card uses one inner padding, --card-pad (14px, `p-card`); CardHeader/CardContent keep the shadcn API so
// older screens compose the same way.
export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} data-selectable className={cn('surface min-w-0 rounded-2xl', className)} {...props} />
  ),
);
Card.displayName = 'Card';

export const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col gap-0.5 px-card pb-3 pt-card', className)} {...props} />
  ),
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn('m-0 font-display text-[17px] font-semibold tracking-[-0.01em]', className)} {...props} />
  ),
);
CardTitle.displayName = 'CardTitle';

export const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn('m-0 text-[13px] text-muted-foreground', className)} {...props} />
  ),
);
CardDescription.displayName = 'CardDescription';

export const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('px-card pb-card', className)} {...props} />
  ),
);
CardContent.displayName = 'CardContent';

export const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex items-center gap-3 px-card pb-card', className)} {...props} />
  ),
);
CardFooter.displayName = 'CardFooter';

/**
 * Section card used on almost every screen: title + optional description on
 * the left, optional action on the right, content below. The header is left
 * out when there is no title, description or action; the action wraps under
 * the title when the card is narrow.
 */
export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  pad = 'md',
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  pad?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  // One padding for every card (--card-pad): header and content share the
  // same inset. `pad` is kept for callers but no longer changes it.
  void pad;
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);
  const padding = 'p-card';
  return (
    <Card className={cn(padding, className)}>
      {(title || description || action) && (
        // The actions float right: the title and the first lines of the
        // description wrap beside them, and the description uses the full
        // width once below them (user decision 2026-12-28: no empty column
        // under an icon). Room for the widest hover name is kept, so opening
        // one never re-wraps the title. On phones a full-width action (a
        // search box) goes under the text instead.
        <div data-card-head className="mb-3 flow-root max-sm:has-[.w-full]:flex max-sm:has-[.w-full]:flex-col">
          {(action || title) && (
            <RevealReserve className="float-right mb-1 ml-3 gap-3 max-sm:has-[.w-full]:order-last max-sm:has-[.w-full]:float-none max-sm:has-[.w-full]:ml-0 max-sm:has-[.w-full]:mt-3 max-sm:has-[.w-full]:w-full empty:hidden">
              {title && <div ref={setSlot} className="flex-none empty:hidden" />}
              {action}
            </RevealReserve>
          )}
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
        </div>
      )}
      <CardSlotCtx.Provider value={title ? slot : undefined}>{children}</CardSlotCtx.Provider>
    </Card>
  );
}
