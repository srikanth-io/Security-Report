// First-run / signup (screen 01b): creates the single account for this
// instance. Fields are the ones POST /auth/first-run accepts, plus a
// terms-and-conditions check that stays client-side (local install, no
// server record is needed). Validation runs on every keystroke; text
// inputs are trimmed on blur and on submit.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ui } from '@vapt/content';
import { useSession } from '../providers/session.provider';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { PasswordInput } from '../components/password-input';
import { PasswordRules } from '../components/password-rules';
import { Field, FieldGrid } from '../components/page';
import { AuthLayout } from '../components/auth-layout';
import { ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import {
  emailError,
  newPasswordValid,
  trim,
  usernameError,
} from '../lib/auth-form';
import { Checkbox } from '../components/ui/checkbox';

const t = ui.common.auth.firstRun;

type FieldKey = 'username' | 'firstName' | 'lastName' | 'email' | 'password';

export function FirstRunPage() {
  const { firstRun, state } = useSession();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    username: '',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
  });
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [accepted, setAccepted] = useState(false);
  const [showTermsError, setShowTermsError] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: FieldKey) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((prev) => ({ ...prev, [key]: e.target.value }));

  // Trim a text field when it loses focus; passwords are left alone.
  const blur = (key: FieldKey) => () => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    if (key !== 'password') setValues((prev) => ({ ...prev, [key]: trim(prev[key]) }));
  };

  // Errors appear as soon as a field has text, or once it has been left empty.
  const shown = (key: FieldKey, message: string | undefined) =>
    message && (touched[key] || values[key].length > 0) ? message : undefined;

  const usernameMsg = shown('username', usernameError(values.username));
  const emailMsg = shown('email', emailError(values.email));
  const passwordMsg = touched.password && !values.password ? ui.common.auth.validation.passwordRequired : undefined;

  const credsReady =
    !usernameError(values.username) && !emailError(values.email) && newPasswordValid(values.password);
  const ready = credsReady && accepted;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Re-check on the trimmed values, since the form may submit before blur.
    const clean = {
      username: trim(values.username),
      email: trim(values.email),
      firstName: trim(values.firstName),
      lastName: trim(values.lastName),
    };
    setValues((prev) => ({ ...prev, ...clean }));
    setTouched({ username: true, email: true, password: true });
    if (!credsReady) return;
    if (!accepted) {
      setShowTermsError(true);
      return;
    }
    setErr(null);
    setBusy(true);
    const fullName = [clean.firstName, clean.lastName].filter(Boolean).join(' ');
    try {
      await firstRun({
        username: clean.username,
        password: values.password,
        email: clean.email,
        fullName: fullName || undefined,
      });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      setErr(codeToText(code, t.failed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout variant="side" title={t.title} subtitle={t.subtitle}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3.5" noValidate>
        <Field label={t.username} htmlFor="su-username" error={usernameMsg}>
          <Input
            id="su-username"
            autoComplete="username"
            autoFocus
            placeholder={t.usernamePlaceholder}
            aria-invalid={!!usernameMsg || undefined}
            value={values.username}
            onChange={set('username')}
            onBlur={blur('username')}
          />
        </Field>

        <FieldGrid>
          <Field label={t.firstName} htmlFor="su-firstName">
            <Input
              id="su-firstName"
              autoComplete="given-name"
              placeholder={t.firstNamePlaceholder}
              value={values.firstName}
              onChange={set('firstName')}
              onBlur={blur('firstName')}
            />
          </Field>
          <Field label={t.lastName} htmlFor="su-lastName">
            <Input
              id="su-lastName"
              autoComplete="family-name"
              placeholder={t.lastNamePlaceholder}
              value={values.lastName}
              onChange={set('lastName')}
              onBlur={blur('lastName')}
            />
          </Field>
        </FieldGrid>

        <Field label={t.email} htmlFor="su-email" error={emailMsg}>
          <Input
            id="su-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t.emailPlaceholder}
            aria-invalid={!!emailMsg || undefined}
            value={values.email}
            onChange={set('email')}
            onBlur={blur('email')}
          />
        </Field>

        <Field label={t.password} htmlFor="su-password" error={passwordMsg}>
          <PasswordInput
            id="su-password"
            
            autoComplete="new-password"
            placeholder={t.passwordPlaceholder}
            aria-invalid={!!passwordMsg || undefined}
            aria-describedby="su-password-rules"
            value={values.password}
            onChange={set('password')}
            onBlur={blur('password')}
          />
        </Field>
        <PasswordRules id="su-password-rules" password={values.password} />

        <Checkbox
          className="mt-1 items-start"
          labelClassName="text-[13px] leading-normal"
          checked={accepted}
          onChange={(e) => { setAccepted(e.target.checked); if (e.target.checked) setShowTermsError(false); }}
          aria-describedby={showTermsError ? 'su-terms-error' : undefined}
          label={
            <span className="text-muted-foreground">
              {t.terms.prefix}
              <Link to="/terms" className="underline underline-offset-2">
                {t.terms.tos}
              </Link>
              {t.terms.and}
              <Link to="/privacy" className="underline underline-offset-2">
                {t.terms.privacy}
              </Link>
              {t.terms.suffix}
            </span>
          }
        />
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
