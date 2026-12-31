import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
import { api } from '../../lib/api';
import { Alert } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { ArrowRight } from '../../components/icons';
import { engagementTabHref } from '../../components/engagement-header';
import type { Tone } from '../../components/ui/badge';
import { formatDate } from './format';

export type EngagementDocument = {
  id: string;
  name: string;
  kind: string;
  mime: string;
  size: number;
  createdAt: string;
};

export type Authorization = {
  id: string;
  approvedBy: string;
  approverRole?: string | null;
  approvedOn: string;
  scope: string;
  validFrom?: string | null;
  validUntil?: string | null;
  documentId?: string | null;
  document?: EngagementDocument | null;
};

export type AuthorizationState = 'active' | 'upcoming' | 'expired';
export const AUTHORIZATION_TONE: Record<AuthorizationState, Tone> = { active: 'ok', upcoming: 'neutral', expired: 'high' };

/** The tester's own calendar day: an approval runs to the end of its last day. */
function localToday(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function authorizationState(a: Authorization): AuthorizationState {
  const today = localToday();
  if (a.validUntil && a.validUntil.slice(0, 10) < today) return 'expired';
  if (a.validFrom && a.validFrom.slice(0, 10) > today) return 'upcoming';
  return 'active';
}

export const authorizationsKey = (engagementId: string) => ['authorizations', engagementId];

/** Shown while no recorded authorization covers today. A reminder only: nothing is blocked. */
export function AuthorizationAlert({ engagementId, linkToWorkspace }: { engagementId: string; linkToWorkspace?: boolean }) {
  const t = ui.engagement.workspace.authorizations.alert;
  const q = useQuery({
    queryKey: authorizationsKey(engagementId),
    queryFn: () => api.get<Authorization[]>(`/engagements/${engagementId}/listAuthorizations`),
  });
  if (!q.data) return null;
  const states = q.data.map(authorizationState);
  if (states.includes('active')) return null;

  const upcoming = q.data.filter((a) => authorizationState(a) === 'upcoming').map((a) => a.validFrom!).sort()[0];
  const ended = q.data.filter((a) => authorizationState(a) === 'expired').map((a) => a.validUntil!).sort().at(-1);
  const [title, body] = upcoming
    ? [t.upcoming(formatDate(upcoming)), t.upcomingBody]
    : ended
      ? [t.expired(formatDate(ended)), t.expiredBody]
      : [t.missing, t.missingBody];

  return (
    <Alert
      variant="warning"
      title={title}
      action={
        linkToWorkspace && (
          <Button asChild variant="outline" size="icon-sm" aria-label={t.open}>
            <Link to={engagementTabHref(engagementId, 'workspace')}>
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )
      }
    >
      {body}
    </Alert>
  );
}
