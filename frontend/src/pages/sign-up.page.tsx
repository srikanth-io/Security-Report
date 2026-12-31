// Create account (/signup), linked from sign-in. The request opens nothing until
// an owner approves it in Settings, People, so this ends on a waiting message.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
import { AuthLayout } from '../components/auth-layout';
import { Button } from '../components/ui/button';
import { api } from '../lib/api';
import { SignUpForm } from './first-run.page';

const t = ui.common.auth.signUp;

export function SignUpPage() {
  const [sent, setSent] = useState(false);
  if (sent) {
    return (
      <AuthLayout variant="side" art="pending" title={t.doneTitle} subtitle={t.doneBody}>
        <Button asChild><Link to="/login">{t.back}</Link></Button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout variant="side" art="signup" title={t.title} subtitle={t.subtitle}>
      <SignUpForm
        submit={async (input) => {
          await api.post('/auth/requestAccount', input);
          setSent(true);
        }}
      />
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span>{t.haveAccount}</span>
        <Button asChild variant="link" className="text-xs">
          <Link to="/login" onMouseDown={(e) => e.preventDefault() /* as on the sign-in page: the first click must count */}>{t.signIn}</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
