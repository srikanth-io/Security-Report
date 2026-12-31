// Legal pages for the signup checkbox: Terms of Service and Privacy
// Notice. Copy lives in @security-report/content (common.auth.tos / .privacy). The
// same chrome works for both; the component picks which block to render
// via `kind`.
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from '../components/icons';
import { ui } from '@security-report/content';
import { AuthLayout } from '../components/auth-layout';
import { Button } from '../components/ui/button';

type Kind = 'tos' | 'privacy';

function LegalPage({ kind }: { kind: Kind }) {
  const navigate = useNavigate();
  const t = kind === 'tos' ? ui.common.auth.tos : ui.common.auth.privacy;
  return (
    <AuthLayout
      variant="document"
      art={kind === 'tos' ? 'document' : 'privacy'}
      title={t.title}
      subtitle={t.subtitle}
      top={
        <Button variant="outline" size="sm" className="pl-2.5" onClick={() => navigate(-1)}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {ui.common.actions.back}
        </Button>
      }
    >
      <div className="flex flex-col gap-4 text-[13px] leading-relaxed">
        {t.sections.map((s) => (
          <section key={s.heading}>
            <h3 className="text-sm font-semibold text-foreground">{s.heading}</h3>
            <p className="mt-1 text-muted-foreground">{s.body}</p>
          </section>
        ))}
      </div>
    </AuthLayout>
  );
}

export function TermsPage() {
  return <LegalPage kind="tos" />;
}

export function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
