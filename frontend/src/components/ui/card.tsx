import * as React from 'react';
import { cn } from '../../lib/utils';

// Card (LC27). 18px radius, soft shadow in light, 1px border in dark (`.surface`).
// Default padding is 22px; CardHeader/CardContent keep the shadcn API so
// older screens compose the same way.
export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('surface rounded-2xl', className)} {...props} />
  ),
);
Card.displayName = 'Card';

export const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col gap-0.5 px-[22px] pb-[18px] pt-[22px]', className)} {...props} />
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
    <div ref={ref} className={cn('px-[22px] pb-[22px]', className)} {...props} />
  ),
);
CardContent.displayName = 'CardContent';

export const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex items-center gap-3 px-[22px] pb-[22px]', className)} {...props} />
  ),
);
CardFooter.displayName = 'CardFooter';

/**
 * Section card used on almost every screen: title + optional description on
 * the left, optional action on the right, content below. Renders nothing for
 * the header when no title is given.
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
  const padding = { xs: 'p-2.5', sm: 'p-[18px]', md: 'p-[22px]', lg: 'p-[26px]' }[pad];
  return (
    <Card className={cn(padding, className)}>
      {(title || action) && (
        <div className="mb-[18px] flex flex-wrap items-start justify-between gap-4">
          <div>
            {title && <CardTitle>{title}</CardTitle>}
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {action}
        </div>
      )}
      {children}
    </Card>
  );
}
