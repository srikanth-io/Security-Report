// Forgot-password screen for a local, single-user install: there is no
// email reset flow. The page explains the three paths back in: passkey,
// recovery code or wiping the user row from the database. All copy lives
// in @vapt/content (common.auth.forgot).
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, LifeBuoy, Terminal } from 'lucide-react';
import { ui } from '@vapt/content';
import { AuthLayout } from '../components/auth-layout';
import { Button } from '../components/ui/button';

const t = ui.common.auth.forgot;
const back = ui.common.back;

type Path = { title: string; body: string; icon: React.ReactNode; cta?: string; onClick?: () => void; hint?: string };

export function ForgotPasswordPage() {
  const navigate = useNavigate();

  // Clicking "Use a passkey" or "Enter a recovery code" sends the user
  // back to /login — both options live as steps inside the login flow.
  const paths: Path[] = [
    {
      title: t.passkey.title,
      body: t.passkey.body,
      icon: <KeyRound aria-hidden="true" className="h-4 w-4" />,
      cta: t.passkey.cta,
      onClick: () => navigate('/login'),
    },
    {
      title: t.recovery.title,
      body: t.recovery.body,
      icon: <LifeBuoy aria-hidden="true" className="h-4 w-4" />,
      cta: t.recovery.cta,
      onClick: () => navigate('/login'),
    },
    {
      title: t.reset.title,
      body: t.reset.body,
      icon: <Terminal aria-hidden="true" className="h-4 w-4" />,
      hint: t.reset.hint,
    },
  ];

  return (
    <AuthLayout
      title={t.title}
      subtitle={t.subtitle}
      top={
        <Button variant="outline" size="sm" className="pl-2.5" onClick={() => navigate('/login')}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {back.signIn}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-[13px] text-muted-foreground">{t.intro}</p>
        <ul className="flex flex-col gap-3">
          {paths.map((p) => (
            <li key={p.title} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 font-medium">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/[0.1] text-primary">
                  {p.icon}
                </span>
                {p.title}
              </div>
              <p className="mt-2 text-[13px] text-muted-foreground">{p.body}</p>
              {p.cta && p.onClick && (
                <Button variant="outline" size="sm" className="mt-3" onClick={p.onClick}>
                  {p.cta}
                </Button>
              )}
              {p.hint && (
                <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                  {p.hint}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </AuthLayout>
  );
}
