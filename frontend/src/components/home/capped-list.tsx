import * as React from 'react';
import { ui } from '@security-report/content';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Sheet, SheetContent } from '../ui/sheet';

/** Rows a dashboard card shows by default before "View all N" opens the sheet. */
export const CARD_LIST_MAX = 2;

/** Rows a sheet draws at a time, so thousands of them open at once. */
const SHEET_STEP = 100;

/** A long list in a sheet: 100 rows, then a button for the next 100. */
export function SteppedList<T>({ items, className, children }: { items: T[]; className?: string; children: (item: T) => React.ReactNode }) {
  const [shown, setShown] = React.useState(SHEET_STEP);
  const left = items.length - shown;
  return (
    <>
      <ul className={cn('m-stagger m-0 flex list-none flex-col gap-2 p-0', className)}>{items.slice(0, shown).map(children)}</ul>
      {left > 0 && (
        <Button variant="link" className="mt-2" onClick={() => setShown(shown + SHEET_STEP)}>
          {ui.home.dashboard.showMore(Math.min(left, SHEET_STEP))}
        </Button>
      )}
    </>
  );
}

/**
 * A dashboard card list: the first `max` items (two by default; `children` draws each as an <li>) show in the
 * card; when there are more, the total count shows as a text link that opens
 * a bottom sheet with every row, so the card stays short (user decision 2026-12-21). Rows keep their
 * own links, so a row in the sheet opens the same page as in the card.
 */
export function CappedList<T>({
  title,
  description,
  items,
  max = CARD_LIST_MAX,
  className,
  children,
}: {
  title: string;
  description?: string;
  items: T[];
  /** Rows shown in the card; the default is two. */
  max?: number;
  className?: string;
  children: (item: T) => React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const extra = items.length - max;

  return (
    <>
      <ul className={cn('m-stagger m-0 flex list-none flex-col gap-2 p-0', className)}>{items.slice(0, max).map(children)}</ul>
      {extra > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-1 min-h-6 px-1 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          {ui.home.dashboard.viewAll(items.length)}
        </button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        {open && (
          <SheetContent title={title} description={description ?? ui.home.dashboard.allItems(items.length)}>
            <SteppedList items={items} className={className}>{children}</SteppedList>
          </SheetContent>
        )}
      </Sheet>
    </>
  );
}
