// First run (screen 01b): creates the company that runs this instance and its
// owner. The same form signs up an invited person (join.page.tsx) and someone
// asking for an account (sign-up.page.tsx). The
// terms-and-conditions check stays client-side; no server record is needed. Validation runs on every keystroke; text
// inputs are trimmed on blur and on submit.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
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
  cleanUsername,
} from '../lib/auth-form';
import { Checkbox } from '../components/ui/checkbox';

const t = ui.common.auth.firstRun;

type FieldKey = 'username' | 'firstName' | 'lastName' | 'email' | 'password';

export type SignUpInput = { username: string; password: string; email: string; fullName?: string };

export function FirstRunPage() {
  const { firstRun } = useSession();
  const [companyName, setCompanyName] = useState('');
  return (
    <AuthLayout variant="side" title={t.title} subtitle={t.subtitle}>
      <SignUpForm submit={(input) => firstRun({ ...input, companyName: trim(companyName) || undefined })}>
        <Field label={t.company} htmlFor="su-company">
          <Input
            id="su-company"
            autoComplete="organization"
            maxLength={120}
            placeholder={t.companyPlaceholder}
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
          />
        </Field>
      </SignUpForm>
    </AuthLayout>
  );
}

/** The sign-up fields. `children` are extra fields shown above them. */
export function SignUpForm({ submit, children }: { submit: (input: SignUpInput) => Promise<void>; children?: ReactNode }) {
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

  const set = (key: FieldKey) => (e: React.ChangeEvent<HTMLInputElement>) => {
    // The username field only takes lowercase letters, dots and hyphens.
    const value = key === 'username' ? cleanUsername(e.target.value) : e.target.value;
    setValues((prev) => ({ ...prev, [key]: value }));
  };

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
      await submit({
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
    <form onSubmit={onSubmit} className="flex flex-col gap-3.5" noValidate>
      {children}
      <Field label={t.username} htmlFor="su-username" error={usernameMsg} hint={t.usernameHint}>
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
    </form>
  );
}
