import { Check, Circle } from './icons';
import { ui } from '@security-report/content';
import { cn } from '../lib/utils';
import { passwordChecks } from '../lib/auth-form';

// Live checklist for a new password. Each rule ticks as soon as it is met.
const t = ui.common.auth.firstRun.rules;

function RuleItem({ ok, label }: { ok: boolean; label: string }) {
  const Icon = ok ? Check : Circle;
  return (
    <li className={cn('flex items-center gap-2 text-xs', ok ? 'text-state-ok' : 'text-muted-foreground')}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      {label}
    </li>
  );
}

export function PasswordRules({ password, id = 'password-rules' }: { password: string; id?: string }) {
  const checks = passwordChecks(password);
  return (
    <div id={id} className="flex flex-col gap-1.5 rounded-lg bg-muted px-3.5 py-3">
      <span className="text-xs font-medium text-foreground">{t.heading}</span>
      <ul className="flex flex-col gap-1">
        <RuleItem ok={checks.length} label={t.length} />
        <RuleItem ok={checks.classes} label={t.classes} />
      </ul>
    </div>
  );
}
