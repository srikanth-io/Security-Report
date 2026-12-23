import * as React from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from '../icons';
import { cn } from '../../lib/utils';
import { controlClass } from './input';
import { FLOATING_ATTR, useFloating } from './floating';

// Styled dropdown that keeps the native <select> call shape: children are
// <option> elements, onChange receives an event whose target.value is the
// chosen value. The list is drawn in the app's card style instead of the
// platform listbox, so it matches light and dark themes.

type Opt = { value: string; label: React.ReactNode; disabled?: boolean };

export type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value' | 'defaultValue'> & {
  value?: string | number;
  defaultValue?: string | number;
  placeholder?: string;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLButtonElement>) => void;
};

function readOptions(children: React.ReactNode, out: Opt[] = []): Opt[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean }>(child)) return;
    if (child.type === React.Fragment) {
      readOptions((child.props as { children?: React.ReactNode }).children, out);
      return;
    }
    if (child.type === 'option') {
      const p = child.props;
      const value = p.value ?? (typeof p.children === 'string' ? p.children : '');
      out.push({ value: String(value), label: p.children, disabled: p.disabled });
    }
  });
  return out;
}

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    { className, children, value, defaultValue, onChange, name, disabled, id, placeholder, onBlur, ...props },
    ref,
  ) => {
    const options = React.useMemo(() => readOptions(children), [children]);
    const uid = React.useId();
    const listId = `${uid}-list`;
    const [inner, setInner] = React.useState(String(defaultValue ?? options[0]?.value ?? ''));
    const current = value !== undefined ? String(value) : inner;
    const selectedIndex = options.findIndex((o) => o.value === current);
    const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

    const [open, setOpen] = React.useState(false);
    const [active, setActive] = React.useState(-1);
    const wrapRef = React.useRef<HTMLDivElement>(null);
    const btnRef = React.useRef<HTMLButtonElement | null>(null);
    const listRef = React.useRef<HTMLUListElement>(null);
    // The room the list needs: its rows (about 36px each), at most 256px.
    const listStyle = useFloating(btnRef, open, Math.min(256, options.length * 36 + 8));
    const { visibility, maxHeight } = listStyle;

    const setRefs = React.useCallback(
      (node: HTMLButtonElement | null) => {
        btnRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const close = React.useCallback(() => {
      setOpen(false);
      setActive(-1);
    }, []);

    const pick = (i: number) => {
      const opt = options[i];
      if (!opt || opt.disabled) return;
      if (value === undefined) setInner(opt.value);
      onChange?.({
        target: { value: opt.value, name },
        currentTarget: { value: opt.value, name },
      } as unknown as React.ChangeEvent<HTMLSelectElement>);
      close();
      btnRef.current?.focus({ preventScroll: true });
    };

    const openList = () => {
      if (disabled) return;
      setOpen(true);
      setActive(selectedIndex >= 0 ? selectedIndex : 0);
    };

    React.useEffect(() => {
      if (!open) return;
      const onDown = (e: MouseEvent) => {
        const target = e.target as Node;
        if (!wrapRef.current?.contains(target) && !listRef.current?.contains(target)) close();
      };
      document.addEventListener('mousedown', onDown);
      return () => document.removeEventListener('mousedown', onDown);
    }, [open, close]);

    React.useEffect(() => {
      // Scroll the list only: scrollIntoView would move the page as well.
      const list = listRef.current;
      const item = open && active >= 0 ? list?.querySelector<HTMLElement>(`[data-idx="${active}"]`) : null;
      if (!list || !item) return;
      // Offsets, not on-screen boxes: the opening motion scales those.
      const pad = 4;
      if (item.offsetTop - pad < list.scrollTop) list.scrollTop = item.offsetTop - pad;
      else if (item.offsetTop + item.offsetHeight + pad > list.scrollTop + list.clientHeight)
        list.scrollTop = item.offsetTop + item.offsetHeight + pad - list.clientHeight;
    }, [open, active, visibility, maxHeight]);

    const step = (dir: 1 | -1) => {
      if (options.length === 0) return;
      let i = active;
      for (let n = 0; n < options.length; n++) {
        i = (i + dir + options.length) % options.length;
        if (!options[i].disabled) break;
      }
      setActive(i);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (!open) {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
          e.preventDefault();
          openList();
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        step(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (active >= 0) pick(active);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'Tab') {
        close();
      }
    };

    const hasWidth = /(^|\s)w-/.test(className ?? '');

    return (
      <div ref={wrapRef} className={cn('relative', hasWidth ? 'inline-block max-w-full align-middle' : 'block w-full')}>
        <button
          {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}
          ref={setRefs}
          type="button"
          id={id}
          name={undefined}
          disabled={disabled}
          onBlur={onBlur}
          onClick={() => (open ? close() : openList())}
          onKeyDown={onKeyDown}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active >= 0 ? `${uid}-${active}` : undefined}
          className={cn(controlClass, 'flex h-10 items-center justify-between gap-2 text-left', 'cursor-pointer', className)}
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>
            {selected ? selected.label : (placeholder ?? '')}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150', open && 'rotate-180')}
          />
        </button>

        {name && <input type="hidden" name={name} value={current} />}

        {open &&
          createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            {...{ [FLOATING_ATTR]: '' }}
            style={listStyle}
            className="surface max-h-64 overflow-auto rounded-lg p-1 shadow-lg"
          >
            {options.map((opt, i) => {
              const isSelected = i === selectedIndex;
              const isActive = i === active;
              return (
                <li
                  key={`${opt.value}-${i}`}
                  id={`${uid}-${i}`}
                  data-idx={i}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => !opt.disabled && setActive(i)}
                  onClick={() => pick(i)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm text-foreground',
                    isActive && 'bg-muted',
                    isSelected && 'font-semibold',
                    opt.disabled && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
      </div>
    );
  },
);
Select.displayName = 'Select';
