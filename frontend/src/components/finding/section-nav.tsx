import { Circle, CircleCheck } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Card } from '../ui/card';

// Section nav (LC38): the narrative's sections down the left, each with a
// mark that says whether it has been written.
export type SectionNavItem<K extends string> = { key: K; label: string; done: boolean };

export function SectionNav<K extends string>({
  items,
  active,
  onSelect,
  label,
  doneLabel,
  missingLabel,
}: {
  items: Array<SectionNavItem<K>>;
  active: K;
  onSelect: (key: K) => void;
  /** aria-label of the nav. */
  label: string;
  doneLabel: string;
  missingLabel: string;
}) {
  return (
    <Card className="p-2.5">
      <nav aria-label={label} className="flex min-w-0 flex-col gap-0.5">
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            aria-current={it.key === active ? 'true' : undefined}
            onClick={() => onSelect(it.key)}
            className={cn(
              'flex h-9 items-center gap-2 rounded-lg px-2.5 text-left text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              it.key === active ? 'bg-accent font-medium' : 'bg-transparent font-normal hover:bg-muted',
            )}
          >
            <span className={it.done ? 'text-state-ok' : 'text-muted-foreground'}>
              {it.done ? (
                <CircleCheck aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Circle aria-hidden="true" className="h-4 w-4" />
              )}
            </span>
            <span className="min-w-0 flex-1 truncate">{it.label}</span>
            <span className="sr-only">{it.done ? doneLabel : missingLabel}</span>
          </button>
        ))}
      </nav>
    </Card>
  );
}
