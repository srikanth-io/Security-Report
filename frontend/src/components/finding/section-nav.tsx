import { Circle, CircleCheck } from 'lucide-react';
import { Card } from '../ui/card';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';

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
      <Tabs value={active} onValueChange={(v) => onSelect(v as K)} orientation="vertical" aria-label={label} className="min-w-0">
        <TabsList className="flex h-auto w-full min-w-0 flex-col items-stretch gap-0.5 border-0 p-0">
          {items.map((it) => (
            <TabsTrigger
              key={it.key}
              value={it.key}
              className="h-9 justify-start gap-2 rounded-lg px-2.5 text-left text-sm font-normal text-foreground after:hidden hover:bg-muted data-[state=active]:bg-accent data-[state=active]:font-medium"
            >
              <span className={it.done ? 'text-state-ok' : 'text-muted-foreground'}>
                {it.done ? <CircleCheck aria-hidden="true" className="h-4 w-4" /> : <Circle aria-hidden="true" className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              <span className="sr-only">{it.done ? doneLabel : missingLabel}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </Card>
  );
}
