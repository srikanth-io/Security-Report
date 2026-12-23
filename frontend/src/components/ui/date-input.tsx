import * as React from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from '../icons';
import { ui } from '@vapt/content';
import { cn } from '../../lib/utils';
import { controlClass } from './input';
import { FLOATING_ATTR, useFloating } from './floating';
import { Tooltip } from './tooltip';

// App date picker. Same call shape as the old <Input type="date">: value is
// 'YYYY-MM-DD' (or ''), onChange receives an event whose target.value is that
// string. Renders a calendar in the card style, so it matches the rest of the app.

const t = ui.common.dates;
const CAL_HEIGHT = 330;

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fromIso(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatShort(v: string): string {
  const d = fromIso(v);
  if (!d) return '';
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

export type DateInputProps = {
  id?: string;
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  name?: string;
};

export function DateInput({ id, value = '', onChange, min, max, disabled, className, name, ...aria }: DateInputProps) {
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<Date>(() => fromIso(value) ?? new Date());
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const style = useFloating(btnRef, open, CAL_HEIGHT);

  // Each time the calendar opens, show the month of the current value.
  React.useEffect(() => {
    if (open) setView(fromIso(value) ?? new Date());
  }, [open, value]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!wrapRef.current?.contains(target) && !listRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (v: string) => {
    onChange?.({ target: { value: v } });
    setOpen(false);
    btnRef.current?.focus({ preventScroll: true });
  };

  const selected = fromIso(value);
  const today = new Date();
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells: Array<Date | null> = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(view);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(2024, 0, 1 + i)),
  );
  const minDate = min ? fromIso(min) : null;
  const maxDate = max ? fromIso(max) : null;

  return (
    <div ref={wrapRef} className={cn('relative block w-full', className)}>
      <button
        {...aria}
        ref={btnRef}
        id={id}
        name={undefined}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(controlClass, 'flex h-10 items-center justify-between gap-2 text-left cursor-pointer')}
      >
        <span className={cn('truncate', !selected && 'text-muted-foreground')}>
          {selected ? formatShort(value) : t.placeholder}
        </span>
        <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {name && <input type="hidden" name={name} value={value} />}

      {open &&
        createPortal(
          <div
            ref={listRef}
            {...{ [FLOATING_ATTR]: '' }}
            role="dialog"
            aria-label={aria['aria-label']}
            style={style}
            className="surface rounded-xl p-3 shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between">
              <Tooltip label={t.previousMonth}>
                <button
                  type="button"
                  aria-label={t.previousMonth}
                  onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </button>
              </Tooltip>
              <div className="text-sm font-semibold">{monthLabel}</div>
              <Tooltip label={t.nextMonth}>
                <button
                  type="button"
                  aria-label={t.nextMonth}
                  onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted"
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </Tooltip>
            </div>
            <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[11px] font-semibold uppercase text-muted-foreground">
              {weekdays.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((d, i) => {
                if (!d) return <span key={`b${i}`} />;
                const iso = toIso(d);
                const isSel = iso === value;
                const isToday = toIso(today) === iso;
                const off = (minDate && d < minDate) || (maxDate && d > maxDate);
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={!!off}
                    onClick={() => choose(iso)}
                    aria-pressed={isSel}
                    className={cn(
                      'h-8 rounded-md text-[13px] tabular-nums transition-colors',
                      isSel ? 'bg-primary/[0.12] font-semibold text-foreground' : 'hover:bg-muted',
                      isToday && !isSel && 'ring-1 ring-inset ring-border font-semibold',
                      off && 'cursor-not-allowed opacity-35 hover:bg-transparent',
                    )}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
              <button
                type="button"
                onClick={() => choose(toIso(new Date()))}
                className="rounded-md px-2 py-1 text-[13px] font-semibold hover:bg-muted"
              >
                {t.today}
              </button>
              <button
                type="button"
                onClick={() => choose('')}
                className="rounded-md px-2 py-1 text-[13px] text-muted-foreground hover:bg-muted"
              >
                {t.clear}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
