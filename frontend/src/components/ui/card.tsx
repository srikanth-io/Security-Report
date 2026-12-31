import * as React from 'react';
import { cn } from '../../lib/utils';
import { CardSlotCtx } from './action-slot';
import { RevealReserve } from './reveal-text';

// Card (LC27). 18px radius, a thin light border and a minimal shadow (`.surface`).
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
        // one never re-wraps the title. A toolbar with fields sits beside
        // the text while both fit, and goes under it when they do not.
        <div data-card-head className="group/head mb-3 flow-root has-[:is(.w-full,input)]:flex has-[:is(.w-full,input)]:flex-wrap has-[:is(.w-full,input)]:items-start has-[:is(.w-full,input)]:gap-3">
          {(action || title) && (
            <RevealReserve className="float-right mb-1 ml-3 gap-3 has-[:is(.w-full,input)]:order-last has-[:is(.w-full,input)]:float-none has-[:is(.w-full,input)]:mb-0 has-[:is(.w-full,input)]:ml-auto has-[:is(.w-full,input)]:max-w-full max-sm:has-[:is(.w-full,input)]:w-full empty:hidden">
              {title && <div ref={setSlot} className="flex-none empty:hidden" />}
              {action}
            </RevealReserve>
          )}
          <div className="contents group-has-[:is(.w-full,input)]/head:block group-has-[:is(.w-full,input)]/head:min-w-0 group-has-[:is(.w-full,input)]/head:flex-[1_1_220px]">
            {title && <CardTitle>{title}</CardTitle>}
            {description && <CardDescription>{description}</CardDescription>}
          </div>
        </div>
      )}
      <CardSlotCtx.Provider value={title ? slot : undefined}>{children}</CardSlotCtx.Provider>
    </Card>
  );
}
