import * as React from 'react';
import { Ellipsis } from '../icons';
import { Button } from '../ui/button';
import { ui } from '@security-report/content';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

// Row actions menu: the ghost "..." button at the end of a table row.
export type RowMenuItem = {
  label: string;
  onSelect: () => void;
  icon?: React.ReactNode;
  destructive?: boolean;
};

export function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  if (items.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} label={ui.common.actions.rowActions}>
          <Ellipsis aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent sideOffset={4} className="z-[60] min-w-[160px] rounded-xl">
        {items.map((item) => (
          <DropdownMenuItem key={item.label} destructive={item.destructive} onSelect={item.onSelect} className="h-[34px] text-[13px] font-medium">
            {item.icon}
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
