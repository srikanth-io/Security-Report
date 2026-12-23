import { Check } from './icons';
import { cn } from '../lib/utils';

/**
 * Stepper (LC31). Done steps show a check on the primary colour, the current
 * step shows its number on the primary colour with a medium-weight label,
 * later steps are outlined and muted.
 */
export function Stepper({ steps, current, label }: { steps: readonly string[]; current: number; label: string }) {
  return (
    <ol aria-label={label} className="m-0 flex list-none items-center gap-2 p-0 sm:flex-wrap sm:gap-3">
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li
            key={step}
            aria-current={active ? 'step' : undefined}
            className={cn('flex items-center gap-2 sm:gap-3', i < steps.length - 1 && 'flex-1')}
          >
            <span className="flex items-center gap-2">
              <span
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold',
                  done || active
                    ? 'border-primary/20 bg-primary/[0.09] text-foreground'
                    : 'border-border text-muted-foreground',
                )}
              >
                {done ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span
                className={cn(
                  'whitespace-nowrap text-sm',
                  active && 'font-medium',
                  !done && !active && 'text-muted-foreground',
                  // Phones have room for the current step's name only.
                  !active && 'max-sm:sr-only',
                )}
              >
                {step}
              </span>
            </span>
            {i < steps.length - 1 && <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}
