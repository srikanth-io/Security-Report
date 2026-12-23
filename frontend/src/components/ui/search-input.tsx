import * as React from 'react';
import { Search, X } from '../icons';
import { ui } from '@vapt/content';
import { RevealText } from './reveal-text';
import { cn } from '../../lib/utils';
import { controlClass } from './input';

// Search field used everywhere a list is searched. Typing only edits the
// text; the search runs when Enter is pressed (or the field is cleared), so a
// list does not re-filter on every keystroke. A clear (×) button appears at
// the right end once there is text.
export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'defaultValue'> {
  /** The search that is applied now. */
  value: string;
  /** Called with the new search on Enter, and with '' when cleared. */
  onSearch: (value: string) => void;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ value, onSearch, className, onKeyDown, ...props }, ref) => {
    const t = ui.common.searchField;
    const [draft, setDraft] = React.useState(value);
    const inner = React.useRef<HTMLInputElement | null>(null);

    // A search changed from outside (e.g. "Clear filters") shows in the field.
    React.useEffect(() => setDraft(value), [value]);

    function clear() {
      setDraft('');
      if (value !== '') onSearch('');
      inner.current?.focus();
    }

    return (
      <div className={cn('group/search relative w-full', className)}>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <input
          {...props}
          ref={(el) => {
            inner.current = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          type="search"
          enterKeyHint="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            onKeyDown?.(e);
            if (e.defaultPrevented) return;
            if (e.key === 'Enter') {
              // Keep Enter from submitting a surrounding form.
              e.preventDefault();
              onSearch(draft.trim());
            } else if (e.key === 'Escape' && draft) {
              e.preventDefault();
              e.stopPropagation();
              clear();
            }
          }}
          className={cn(
            controlClass,
            'h-10 pl-9 [&::-webkit-search-cancel-button]:appearance-none',
            draft ? 'pr-9 transition-[padding] duration-300 group-has-[[data-rv-open]]/search:pr-32' : 'pr-3.5',
          )}
        />
        {draft && (
          <button
            type="button"
            aria-label={t.clear}
            data-reveal=""
            onClick={clear}
            className="group/rv m-fade-in absolute right-2 top-1/2 inline-flex h-6 min-w-6 -translate-y-1/2 items-center justify-center px-[5px] text-[13px] font-medium rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="h-3.5 w-3.5" />
            <RevealText textClassName="pr-1">{t.clear}</RevealText>
          </button>
        )}
      </div>
    );
  },
);
SearchInput.displayName = 'SearchInput';
