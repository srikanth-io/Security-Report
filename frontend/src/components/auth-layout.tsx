import * as React from 'react';
import { Check } from 'lucide-react';
import { ui } from '@vapt/content';
import { Wordmark } from './page';

// Sign-in screens are split: the form on the left, the dark brand panel on
// the right with the three value points and the local-instance footer line.
const t = ui.common.auth;

export function AuthLayout({
  title,
  subtitle,
  top,
  children,
}: {
  title: string;
  subtitle?: string;
  top?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-wrap items-stretch bg-card text-foreground">
      <div className="flex flex-[1_1_440px] flex-col gap-8 px-8 py-10">
        <div>
          <Wordmark size={20} />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="flex w-full max-w-[380px] flex-col gap-5">
            {top && <div>{top}</div>}
            <div>
              <h1 className="m-0 font-display text-[34px] font-bold tracking-[-0.03em]">{title}</h1>
              {subtitle && <div className="mt-1.5 text-sm text-muted-foreground">{subtitle}</div>}
            </div>
            {children}
          </div>
        </div>
      </div>
      <aside className="m-4 flex flex-[1_1_440px] flex-col justify-between gap-10 rounded-[20px] bg-panel px-[52px] py-12 text-white">
        <div className="font-mono text-xs tracking-[0.08em] opacity-85">{ui.common.brand.product}</div>
        <div className="flex max-w-[460px] flex-col gap-7">
          <div className="font-display text-[46px] font-bold leading-[1.04] tracking-[-0.03em]">{t.tagline}</div>
          <div className="flex flex-col gap-4">
            {t.points.map((p) => (
              <div key={p.title} className="flex items-start gap-3">
                <span className="flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full bg-white/[0.18]">
                  <Check aria-hidden="true" className="h-3.5 w-3.5" />
                </span>
                <div>
                  <div className="font-semibold">{p.title}</div>
                  <div className="text-[13px] opacity-85">{p.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="font-mono text-xs opacity-85">{t.footer}</div>
      </aside>
    </main>
  );
}

/** "or" divider between the primary and the alternative sign-in action. */
export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {t.signIn.or}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
