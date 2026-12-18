// First-run / signup (screen 01b): creates the single account for this
// instance. Fields are the ones POST /auth/first-run accepts, plus a
// terms-and-conditions check that stays client-side (local install, no
// server record is needed).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ui } from '@vapt/content';
import { useSession } from '../providers/session.provider';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Field, FieldGrid } from '../components/page';
import { AuthLayout } from '../components/auth-layout';
import { ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';

const t = ui.common.auth.firstRun;

/** At least 12 characters with three of: upper, lower, digit, symbol. */
function strongEnough(pw: string): boolean {
  const classes = [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(pw)).length;
  return pw.length >= 12 && classes >= 3;
}

export function FirstRunPage() {
  const { firstRun, state } = useSession();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fullName, setFullName] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [showTermsError, setShowTermsError] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mismatch = confirm.length > 0 && confirm !== password;
  const weak = password.length > 0 && !strongEnough(password);
  const credsReady =
    username.trim().length >= 3 && strongEnough(password) && confirm === password;
  const ready = credsReady && accepted;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!credsReady) return;
    if (!accepted) {
      setShowTermsError(true);
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      await firstRun({ username: username.trim(), password, fullName: fullName.trim() || undefined });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      setErr(codeToText(code, t.failed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={t.title} subtitle={t.subtitle}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3.5" noValidate>
        <Field label={t.username} htmlFor="su-username">
          <Input
            id="su-username"
            autoComplete="username"
            autoFocus
            placeholder={t.usernamePlaceholder}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>
        <FieldGrid>
          <Field label={t.password} htmlFor="su-password">
            <Input
              id="su-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={weak || undefined}
              aria-describedby="su-password-hint"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label={t.confirm} htmlFor="su-confirm" error={mismatch ? t.mismatch : undefined}>
            <Input
              id="su-confirm"
              type="password"
              autoComplete="new-password"
              aria-invalid={mismatch || undefined}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
        </FieldGrid>
        <div id="su-password-hint" className={weak ? 'text-xs text-sev-critical' : 'text-xs text-muted-foreground'}>
          {t.passwordHint}
        </div>
        <Field label={t.fullName} htmlFor="su-fullName">
          <Input
            id="su-fullName"
            autoComplete="name"
            placeholder={t.fullNamePlaceholder}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </Field>

        <label className="mt-1 flex items-start gap-2 text-[13px]">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--pri))]"
            checked={accepted}
            onChange={(e) => { setAccepted(e.target.checked); if (e.target.checked) setShowTermsError(false); }}
            aria-describedby={showTermsError ? 'su-terms-error' : undefined}
          />
          <span className="text-muted-foreground">
            {t.terms.prefix}
            <Link to="/terms" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {t.terms.tos}
            </Link>
            {t.terms.and}
            <Link to="/privacy" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {t.terms.privacy}
            </Link>
            {t.terms.suffix}
          </span>
        </label>
        {showTermsError && (
          <div id="su-terms-error" role="alert" className="text-xs text-sev-critical">
            {t.terms.error}
          </div>
        )}

        {err && <div role="alert" className="text-xs text-sev-critical">{err}</div>}
        <Button type="submit" loading={busy} disabled={!ready}>{t.submit}</Button>

        {state.status === 'anon' && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>{t.alreadyHaveAccount}</span>
            <Button variant="link" className="h-auto p-0 text-xs" type="button" onClick={() => navigate('/login')}>
              {t.signIn}
            </Button>
          </div>
        )}
      </form>
    </AuthLayout>
  );
}
