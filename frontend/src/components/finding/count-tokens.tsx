import { useQuery } from '@tanstack/react-query';
import { COUNT_TOKENS, fillCountTokens, unknownCountTokens, type CountToken, type NarrativeCounts } from '@security-report/shared';
import { ui } from '@security-report/content';
import { Plus } from '../icons';
import { api } from '../../lib/api';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

const t = ui.finding.narrative.counts;

const useCounts = (roundId: string) =>
  useQuery({
    queryKey: ['narrativeCounts', roundId],
    queryFn: () => api.get<NarrativeCounts>(`/rounds/${roundId}/getNarrativeCounts`, { quiet: true }),
  });

/** Menu of the counts a narrative can print, each with its value now; picking one inserts its token. */
export function CountTokenMenu({ roundId, onInsert, onClosed }: { roundId: string; onInsert: (token: string) => void; onClosed: () => void }) {
  const counts = useCounts(roundId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label={t.insert}>
          <Plus aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-[min(320px,calc(100vw-24px))]"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          onClosed();
        }}
      >
        <DropdownMenuLabel>{counts.isError ? t.loadFailed : t.menu}</DropdownMenuLabel>
        {counts.isError && (
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              void counts.refetch();
            }}
          >
            {t.retry}
          </DropdownMenuItem>
        )}
        {COUNT_TOKENS.map((k: CountToken) => (
          <DropdownMenuItem key={k} className="py-1.5" onSelect={() => onInsert(`{{${k}}}`)}>
            {t.names[k]}
            {counts.data && <DropdownMenuShortcut>{counts.data[k]}</DropdownMenuShortcut>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Under the text: how it prints once the tokens are filled, and any token that is not a count. */
export function CountTokenPreview({ roundId, text }: { roundId: string; text: string }) {
  const counts = useCounts(roundId);
  const unknown = unknownCountTokens(text);
  const filled = counts.data ? fillCountTokens(text, counts.data) : text;
  if (filled === text && unknown.length === 0) return null;
  return (
    <div className="mt-3 flex flex-col gap-1.5 text-[13px]">
      {filled !== text && (
        <div className="rounded-lg bg-muted p-3">
          <div className="mb-1 text-xs font-medium text-muted-foreground">{t.prints}</div>
          <p className="m-0 whitespace-pre-wrap">{filled}</p>
        </div>
      )}
      {unknown.length > 0 && <p className="m-0 text-xs text-sev-high">{t.unknown(unknown.map((n) => `{{${n}}}`).join(', '))}</p>}
    </div>
  );
}
