// Opened from an invitation link (/join#<token>). The token sits after the #,
// so the browser never sends it as part of an address. Shows which company the
// link is for, then the same sign-up form as first run.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ui } from '@security-report/content';
import { AuthLayout } from '../components/auth-layout';
import { ErrorState } from '../components/page';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/misc';
import { api, ApiError } from '../lib/api';
import { useSession } from '../providers/session.provider';
import { SignUpForm } from './first-run.page';

const t = ui.common.auth.join;

type Invite = { company: string; role: string };

export function JoinPage() {
  const { state, acceptInvite, logout } = useSession();
  const navigate = useNavigate();
  // Read once: the token must survive a sign-out on this page.
  const [token] = useState(() => window.location.hash.slice(1));
  const signedIn = state.status === 'authed';

  const invite = useQuery({
    queryKey: ['invite', token],
    queryFn: () => api.post<Invite>('/auth/readInvite', { token }),
    enabled: !!token && !signedIn,
  });

  if (signedIn) {
    return (
      <AuthLayout variant="side" art="switch" title={t.signedInTitle} subtitle={t.signedInBody(state.me.username)}>
        <Button onClick={() => void logout()}>{t.signOut}</Button>
        <Link to="/" className="text-xs">{t.stay}</Link>
      </AuthLayout>
    );
  }

  const invalid = !token || (invite.error instanceof ApiError && invite.error.status === 404);
  if (invalid) {
    return (
      <AuthLayout variant="side" art="broken" title={t.invalidTitle} subtitle={t.invalidBody}>
        <Button onClick={() => navigate('/login')}>{ui.common.auth.firstRun.signIn}</Button>
      </AuthLayout>
    );
  }
  if (invite.isError) return <ErrorState onRetry={() => void invite.refetch()} />;
  if (!invite.data) {
    return (
      <AuthLayout variant="side" art="invite" title={t.loading}>
        <Skeleton className="h-[320px] rounded-xl" />
      </AuthLayout>
    );
  }

  const { company } = invite.data;
  return (
    <AuthLayout variant="side" art="invite" title={t.title(company)} subtitle={t.existingCompany}>
      <SignUpForm
        submit={async (input) => {
          await acceptInvite({ token, ...input });
          navigate('/', { replace: true });
        }}
      />
    </AuthLayout>
  );
}
