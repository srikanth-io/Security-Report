import * as React from 'react';
import { ui } from '@vapt/content';
import { cn } from '../../lib/utils';
import { Sheet, SheetContent } from '../ui/sheet';

/** Rows a dashboard card shows by default before "View all N" opens the sheet. */
export const CARD_LIST_MAX = 2;

/**
 * A dashboard card list: the first `max` rows (each an <li>; two by default) show in the
 * card; when there are more, the total count shows as a text link that opens
 * a bottom sheet with every row, so the card stays short (user decision 2026-12-21). Rows keep their
 * own links, so a row in the sheet opens the same page as in the card.
 */
export function CappedList({
  title,
  description,
  max = CARD_LIST_MAX,
  className,
  children,
}: {
  title: string;
  description?: string;
  /** Rows shown in the card; the default is two. */
  max?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const rows = React.Children.toArray(children);
  const extra = rows.length - max;
  const list = cn('m-stagger m-0 flex list-none flex-col gap-2 p-0', className);

  return (
    <>
      <ul className={list}>{rows.slice(0, max)}</ul>
      {extra > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-2 px-1 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          {ui.home.dashboard.viewAll(rows.length)}
        </button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        {open && (
          <SheetContent title={title} description={description ?? ui.home.dashboard.allItems(rows.length)}>
            <ul className={list}>{rows}</ul>
          </SheetContent>
        )}
      </Sheet>
    </>
  );
}
