import * as React from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from '../icons';
import { cn } from '../../lib/utils';
import { controlClass } from './input';
import { FLOATING_ATTR, useFloating } from './floating';
import { usePresence } from '../../lib/use-presence';

// Styled dropdown that keeps the native <select> call shape: children are
// <option> elements, onChange receives an event whose target.value is the
// chosen value. The list is drawn in the app's card style instead of the
// platform listbox, so it matches light and dark themes.

type Opt = { value: string; label: React.ReactNode; text: string; disabled?: boolean };

export type SelectProps = Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value' | 'defaultValue'> & {
  value?: string | number;
  defaultValue?: string | number;
  placeholder?: string;
  /** What the closed field shows for the chosen value; the option's label when left out. */
  display?: (value: string) => React.ReactNode;
  /** Opens the list above the field when there is no room below it. */
  mayOpenUp?: boolean;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLButtonElement>) => void;
};

/** The plain text of an option label, for type-to-select. */
function labelText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(labelText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return labelText(node.props.children);
  return '';
}

/**
 * Type-to-select: the option the typed text points at. Best is a label that
 * starts with it, then a word in the label that does ("kol" → "Asia/Kolkata",
 * "91" → "+91 India"), then a label that contains it anywhere.
 */
function findTyped(options: Opt[], typed: string, from: number): number {
  const q = typed.toLowerCase();
  if (!q) return -1;
  const n = options.length;
  // A repeated single letter steps through the options that start with it.
  const repeat = q.length > 1 && [...q].every((c) => c === q[0]);
  const needle = repeat ? q[0] : q;
  const start = repeat ? from + 1 : from;
  const tiers: Array<(t: string) => boolean> = [
    (t) => t.startsWith(needle),
    (t) => t.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(needle)),
    (t) => t.includes(needle),
  ];
  for (const test of tiers) {
    for (let k = 0; k < n; k++) {
      const i = (Math.max(0, start) + k) % n;
      const o = options[i];
      if (!o.disabled && test(o.text)) return i;
    }
  }
  return -1;
}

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
      out.push({ value: String(value), label: p.children, text: labelText(p.children).toLowerCase(), disabled: p.disabled });
    }
  });
  return out;
}

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    { className, children, value, defaultValue, onChange, name, disabled, id, placeholder, onBlur, display, mayOpenUp, ...props },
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
    const listStyle = useFloating(btnRef, open, Math.min(256, options.length * 36 + 8), mayOpenUp);
    const { visibility, maxHeight } = listStyle;
    const layer = usePresence(open, 150);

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

    // Letters typed in quick succession build one search; a pause starts a new one.
    const typed = React.useRef({ text: '', at: 0 });
    const typeAhead = (key: string) => {
      const now = Date.now();
      const t = typed.current;
      t.text = now - t.at > 900 ? key : t.text + key;
      t.at = now;
      const from = open ? active : selectedIndex;
      // A longer search starts at the current option, so it can stay on it.
      const i = findTyped(options, t.text, t.text.length > 1 ? Math.max(0, from) : from + 1);
      if (i < 0) return;
      if (open) setActive(i);
      else pick(i);
    };
    const isTyping = () => Date.now() - typed.current.at <= 900 && typed.current.text.length > 0;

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
      // A printable key (a space too, while a search is going on) searches the options.
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key !== ' ' || isTyping())) {
        e.preventDefault();
        typeAhead(e.key);
        return;
      }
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
            {selected ? (display ? display(selected.value) : selected.label) : (placeholder ?? '')}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-fluid', open && 'rotate-180')}
          />
        </button>

        {name && <input type="hidden" name={name} value={current} />}

        {layer.present &&
          createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            data-state={layer.state}
            aria-hidden={open ? undefined : true}
            {...{ [FLOATING_ATTR]: '' }}
            style={open ? listStyle : { ...listStyle, pointerEvents: 'none' }}
            className="surface floating max-h-64 overflow-auto rounded-lg p-1 shadow-lg"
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
                    isActive ? 'bg-muted' : isSelected && 'bg-raised',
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
