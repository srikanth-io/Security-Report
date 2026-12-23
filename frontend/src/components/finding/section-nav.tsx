import { Circle, CircleCheck } from '../icons';
import { Select } from '../ui/select';
import { Tabs, TabsList, TabsTrigger, tabsVerticalTriggerClass } from '../ui/tabs';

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
    <>
      {/* Phones: one list instead of a stack of rows above the text. */}
      <div className="sm:hidden">
        <Select aria-label={label} value={active} onChange={(e) => onSelect(e.target.value as K)}>
          {items.map((it) => (
            <option key={it.key} value={it.key}>
              {`${it.label} · ${it.done ? doneLabel : missingLabel}`}
            </option>
          ))}
        </Select>
      </div>
      <Tabs value={active} onValueChange={(v) => onSelect(v as K)} orientation="vertical" aria-label={label} className="min-w-0 max-sm:hidden">
        <TabsList variant="vertical">
          {items.map((it) => (
            <TabsTrigger
              key={it.key}
              value={it.key}
              className={tabsVerticalTriggerClass}
            >
              <span className={`${it.done ? 'text-state-ok' : 'text-muted-foreground'} inline-flex group-data-[state=active]:text-foreground`}>
                {it.done ? <CircleCheck aria-hidden="true" className="h-4 w-4" /> : <Circle aria-hidden="true" className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              <span className="sr-only">{it.done ? doneLabel : missingLabel}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </>
  );
}
