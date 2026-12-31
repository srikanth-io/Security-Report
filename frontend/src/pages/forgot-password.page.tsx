// Forgot password, in two steps:
//   1. The user enters the username or email.
//   2. The user sets a new password and proves who they are with an
//      authenticator or recovery code. Validation runs on every keystroke.
// The API gives one answer for an unknown account, an account without
// two-factor and a wrong code, so this page cannot be used to find accounts.
// Passwords are stored as an argon2id hash. All copy comes from @security-report/content.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check } from '../components/icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { codeError, newPasswordValid, requiredError, trim } from '../lib/auth-form';
import { AuthLayout } from '../components/auth-layout';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Field } from '../components/page';
import { PasswordInput } from '../components/password-input';
import { PasswordRules } from '../components/password-rules';
import { OtpInput } from '../components/otp-input';

const t = ui.common.auth.forgot;
const v = ui.common.auth.validation;

type Step = 'identify' | 'reset' | 'done';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('identify');
  const [identifier, setIdentifier] = useState('');
  const [identifierTouched, setIdentifierTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // ---- step 1 ----------------------------------------------------------
  const identifierMsg =
    (identifierTouched || identifier.length > 0) ? requiredError(identifier, v.identifierRequired) : undefined;
  const identifyReady = !requiredError(identifier, v.identifierRequired);

  function next(e: React.FormEvent) {
    e.preventDefault();
    const value = trim(identifier);
    setIdentifier(value);
    setIdentifierTouched(true);
    if (value) setStep('reset');
  }

  // ---- step 2 ----------------------------------------------------------
  const passwordMsg = passwordTouched && !password ? ui.common.auth.validation.passwordRequired : undefined;
  const codeOk = useRecovery ? !requiredError(recovery, v.recoveryRequired) : !codeError(code);
  const resetReady = newPasswordValid(password) && codeOk;

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setPasswordTouched(true);
    if (!resetReady) return;
    setErr(null);
    setBusy(true);
    try {
      await api.post('/auth/resetPassword', {
        identifier,
        password,
        ...(useRecovery ? { recoveryCode: trim(recovery) } : { totp: code }),
      });
      setPassword('');
      setStep('done');
    } catch (e) {
      setErr(codeToText(e instanceof ApiError ? e.code : 'HTTP_0', t.failed));
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Button variant="outline" size="sm" className="pl-2.5" onClick={() => navigate('/login')}>
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      {t.back}
    </Button>
  );

  if (step === 'done') {
    return (
      <AuthLayout variant="mail" art="unlocked" title={t.doneTitle} subtitle={t.doneBody} top={back}>
        <div className="flex flex-col items-start gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-raised text-state-ok">
            <Check aria-hidden="true" className="h-6 w-6" />
          </span>
          <Button onClick={() => navigate('/login')}>{t.signIn}</Button>
        </div>
      </AuthLayout>
    );
  }

  if (step === 'identify') {
    return (
      <AuthLayout variant="mail" title={t.title} subtitle={t.subtitle} top={back}>
        <form onSubmit={next} className="flex flex-col gap-4" noValidate>
          <Field label={t.identifier} htmlFor="fp-identifier" error={identifierMsg}>
            <Input
              id="fp-identifier"
              autoComplete="username"
              autoFocus
              placeholder={t.identifierPlaceholder}
              aria-invalid={!!identifierMsg || undefined}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              onBlur={() => { setIdentifierTouched(true); setIdentifier((x) => trim(x)); }}
            />
          </Field>
          <Button type="submit" disabled={!identifyReady}>{t.lookup}</Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout variant="mail" title={t.title} subtitle={t.subtitle} top={back}>
      <form onSubmit={reset} className="flex flex-col gap-4" noValidate>
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3.5 py-2.5 text-[13px]">
          <span className="truncate">{identifier}</span>
          <Button variant="link" type="button" className="h-auto shrink-0 p-0 text-xs" onClick={() => { setStep('identify'); setPassword(''); setCode(''); setRecovery(''); setErr(null); }}>
            {t.change}
          </Button>
        </div>

        <Field label={t.newPassword} htmlFor="fp-password" error={passwordMsg}>
          <PasswordInput
            id="fp-password"
            autoComplete="new-password"
            autoFocus
            placeholder={t.newPasswordPlaceholder}
            aria-invalid={!!passwordMsg || undefined}
            aria-describedby="fp-password-rules"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setPasswordTouched(true)}
          />
        </Field>
        <PasswordRules id="fp-password-rules" password={password} />

        {!useRecovery && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t.code}</span>
            <OtpInput value={code} onChange={setCode} invalid={!!err} />
            <span className="text-xs text-muted-foreground">{t.codeHint}</span>
            <Button variant="link" type="button" className="h-auto self-start p-0 text-xs" onClick={() => { setUseRecovery(true); setErr(null); }}>
              {t.useRecovery}
            </Button>
          </div>
        )}

        {useRecovery && (
          <Field label={t.recovery} htmlFor="fp-recovery">
            <Input
              id="fp-recovery"
              mono
              autoComplete="off"
              placeholder={t.recoveryPlaceholder}
              value={recovery}
              onChange={(e) => setRecovery(e.target.value)}
              onBlur={() => setRecovery((x) => trim(x))}
            />
            <Button variant="link" type="button" className="mt-1 h-auto self-start p-0 text-xs" onClick={() => { setUseRecovery(false); setErr(null); }}>
              {t.useCode}
            </Button>
          </Field>
        )}

        <p className="m-0 text-xs text-muted-foreground">{t.noFactor}</p>
        {err && <div role="alert" className="text-xs text-sev-critical">{err}</div>}
        <Button type="submit" loading={busy} disabled={!resetReady}>{t.submit}</Button>
      </form>
    </AuthLayout>
  );
}
