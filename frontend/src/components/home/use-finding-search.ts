import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { engagementTabHref } from '../engagement-header';

export type FindingHit = {
  id: string;
  code: string;
  title: string;
  engagement: { id: string; title: string };
  /** The engagement's current round, and the finding's status in it (null when it is not in that round). */
  roundId: string | null;
  status: string | null;
  /** The evidence caption that matched, when one did. */
  caption: string | null;
};

/** `total` counts every match; `rows` holds the first 200. */
type Result = { total: number; rows: FindingHit[] };

/**
 * Findings of every engagement that match `text`. With `asYouType`, each word
 * may match the code, title or engagement, and the request waits for a pause in
 * typing.
 */
export function useFindingSearch(text: string, { asYouType = false } = {}) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 150);
    return () => clearTimeout(timer);
  }, [text]);
  const q = asYouType ? settled : text;
  return useQuery({
    queryKey: ['findings', 'search', q, asYouType],
    queryFn: () =>
      api.get<Result>(`/dashboard/searchFindings?q=${encodeURIComponent(q)}${asYouType ? '&words=1' : ''}`, { quiet: asYouType }),
    enabled: !!q,
    placeholderData: asYouType ? keepPreviousData : undefined,
  });
}

/** The finding editor when the finding is in the current round, otherwise the engagement's findings. */
export const findingHref = (f: FindingHit) =>
  f.roundId && f.status
    ? `/engagements/${f.engagement.id}/rounds/${f.roundId}/findings/${f.id}`
    : engagementTabHref(f.engagement.id, 'findings', f.roundId ?? undefined);
