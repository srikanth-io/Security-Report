// Sign-in (screens 01, 01a, 01c, 01d, 01e). One route, five steps:
// password → two-factor code (when the API asks for it) → recovery code as
// fallback, a passkey at any point, and the locked-out state after five
// failures. All text comes from @vapt/content.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Lock } from 'lucide-react';
import { ui } from '@vapt/content';
import { useSession } from '../providers/session.provider';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Alert } from '../components/ui/alert';
import { Field } from '../components/page';
import { AuthLayout, OrDivider } from '../components/auth-layout';
import { OtpInput } from '../components/otp-input';
import { WaveLoader } from '../components/math-loader';
import { ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';

const t = ui.common.auth;
type Step = 'password' | 'code' | 'recovery' | 'passkey';

function BackToSignIn({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="pl-2.5" onClick={onClick}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m15 6-6 6 6 6" />
      </svg>
      {ui.common.back.signIn}
    </Button>
  );
}

export function LoginPage() {
  const { loginPassword, loginPasskey } = useSession();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passkeyFailed, setPasskeyFailed] = useState(false);

  function fail(e: unknown) {
    const code = e instanceof ApiError ? e.code : 'HTTP_0';
    if (code === 'AUTH_LOCKED_OUT') {
      setLocked(true);
      setStep('password');
      setErr(null);
      return;
    }
    setErr(codeToText(code, t.signIn.failed));
  }

  async function submit(extra: { totp?: string; recoveryCode?: string } = {}) {
    setErr(null);
    setBusy(true);
    try {
      const res = await loginPassword(username, password, extra);
      if (res.requiresSecondFactor) {
        setTotp('');
        setStep('code');
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function passkey() {
    setStep('passkey');
    setPasskeyFailed(false);
    setErr(null);
    try {
      await loginPasskey();
    } catch {
      setPasskeyFailed(true);
    }
  }

  function toPassword() {
    setStep('password');
    setErr(null);
  }

  if (step === 'code') {
    return (
      <AuthLayout title={t.twoFactor.title} subtitle={t.twoFactor.subtitle} top={<BackToSignIn onClick={toPassword} />}>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (totp.length === 6) void submit({ totp });
          }}
        >
          <OtpInput value={totp} onChange={setTotp} onComplete={(v) => void submit({ totp: v })} autoFocus invalid={!!err} />
          {err ? (
            <span role="alert" className="text-xs text-sev-critical">{err}</span>
          ) : (
            <span className="text-xs text-muted-foreground">{t.twoFactor.hint}</span>
          )}
          <Button type="submit" loading={busy} disabled={totp.length !== 6}>
            {t.twoFactor.submit}
          </Button>
          <OrDivider />
          <Button variant="outline" onClick={passkey}>
            <KeyRound aria-hidden="true" />
            {t.twoFactor.passkey}
          </Button>
          <Button variant="link" className="self-start" onClick={() => { setErr(null); setStep('recovery'); }}>
            {t.twoFactor.recovery}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  if (step === 'recovery') {
    return (
      <AuthLayout title={t.recovery.title} subtitle={t.recovery.subtitle} top={<BackToSignIn onClick={toPassword} />}>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (recoveryCode.trim()) void submit({ recoveryCode: recoveryCode.trim() });
          }}
        >
          <Field label={t.recovery.label} htmlFor="recovery-code" error={err}>
            <Input
              id="recovery-code"
              mono
              autoFocus
              autoComplete="off"
              placeholder={t.recovery.placeholder}
              value={recoveryCode}
              aria-invalid={!!err || undefined}
              onChange={(e) => setRecoveryCode(e.target.value)}
            />
          </Field>
          <Alert variant="warning" title={t.recovery.lostTitle}>{t.recovery.lostBody}</Alert>
          <Button type="submit" loading={busy} disabled={!recoveryCode.trim()}>
            {t.recovery.submit}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  if (step === 'passkey') {
    return (
      <AuthLayout title={t.passkey.title} subtitle={t.passkey.subtitle} top={<BackToSignIn onClick={toPassword} />}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border p-7 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/[0.12] text-primary">
              <KeyRound aria-hidden="true" className="h-[26px] w-[26px]" />
            </span>
            <div className="font-medium">{passkeyFailed ? t.passkey.failedTitle : t.passkey.waitingTitle}</div>
            <div className="text-[13px] text-muted-foreground">
              {passkeyFailed ? t.passkey.failedBody : t.passkey.waitingBody}
            </div>
            {!passkeyFailed && <WaveLoader label={t.passkey.waiting} />}
          </div>
          <Button variant="outline" onClick={passkey}>{t.passkey.retry}</Button>
          <Button variant="link" className="self-start" onClick={toPassword}>{t.passkey.fallback}</Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t.signIn.title} subtitle={t.signIn.subtitle}>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (username && password) void submit();
        }}
      >
        {locked && (
          <Alert variant="error" title={t.locked.title} icon={<Lock aria-hidden="true" />}>
            {t.locked.body}
          </Alert>
        )}
        <Field label={t.signIn.username} htmlFor="username">
          <Input
            id="username"
            autoComplete="username"
            autoFocus
            placeholder={t.signIn.usernamePlaceholder}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </Field>
        <Field label={t.signIn.password} htmlFor="password" error={err}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder={t.signIn.passwordPlaceholder}
            value={password}
            aria-invalid={!!err || undefined}
            onChange={(e) => { setPassword(e.target.value); setLocked(false); }}
          />
        </Field>
        {!locked && (
          <Button
            variant="link"
            className="-mt-2 h-auto self-start p-0 text-xs"
            onClick={() => navigate('/forgot-password')}
            type="button"
          >
            {t.signIn.forgot}
          </Button>
        )}
        <Button type="submit" loading={busy} disabled={locked || !username || !password}>
          {locked ? t.locked.submit : t.signIn.submit}
        </Button>
        {!locked && (
          <>
            <OrDivider />
            <Button variant="outline" onClick={passkey}>
              <KeyRound aria-hidden="true" />
              {t.signIn.passkey}
            </Button>
          </>
        )}
      </form>
      {!locked && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>{t.signIn.noAccount}</span>
          <Button variant="link" className="h-auto p-0 text-xs" onClick={() => navigate('/signup')}>
            {t.signIn.createAccount}
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
