import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';
import { Wordmark } from './page';
import { Globe, hasWebGL } from './three/globe';
import { AuthArt, type ArtKind } from './auth-art';

// Sign-in shells, one per screen pattern. The form (title, subtitle, top
// link and children) is rendered by the same block in every shell, so the
// content of each step is unchanged; only the frame and illustration move.
//
//   split      sign-in: dark brand card on the left, form on the right
//   full       locked out: centred lock ring above the form
//   side       first run: dark panel left, form sheet right
//   sheet      two-factor: dark stage above, form sheet rising from the bottom
//   stacked    recovery code: form under an illustrated card header
//   immersive  passkey: full dark screen, fingerprint scan above the form

export type AuthVariant = 'split' | 'full' | 'side' | 'sheet' | 'stacked' | 'immersive' | 'mail' | 'document';

const ART_FOR: Record<AuthVariant, ArtKind> = {
  split: 'vault',
  full: 'lock',
  side: 'stack',
  sheet: 'phone',
  stacked: 'recovery',
  immersive: 'fingerprint',
  mail: 'mail',
  document: 'document',
};

const t = ui.common.auth;

export function AuthLayout({
  title,
  subtitle,
  top,
  variant = 'split',
  children,
}: {
  title: string;
  subtitle?: string;
  top?: React.ReactNode;
  variant?: AuthVariant;
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  // Keyed on the route so the form re-animates on every step change.
  // Sheet, stacked and immersive frames are wider than the 400px column.
  const wide = variant === 'sheet' || variant === 'stacked' || variant === 'document';
  const form = (
    <Form key={pathname} title={title} subtitle={subtitle} top={variant === 'immersive' ? undefined : top} className={wide ? 'max-w-none' : undefined}>
      {children}
    </Form>
  );

  if (variant === 'full') return <FullShell form={form} />;
  if (variant === 'side') return <SideShell form={form} />;
  if (variant === 'sheet') return <SheetShell form={form} />;
  if (variant === 'stacked') return <StackedShell form={form} />;
  if (variant === 'immersive') return <SplitShell form={form} art="fingerprint" hero={false} flip topBar={top} />;
  if (variant === 'mail') return <MailShell form={form} />;
  if (variant === 'document') return <DocumentShell form={form} />;
  return <SplitShell form={form} />;
}

/** The form block shared by every shell. */
function Form({
  title,
  subtitle,
  top,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  top?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex w-full max-w-[400px] flex-col gap-5 duration-500 animate-in fade-in-0 slide-in-from-bottom-3',
        className,
      )}
    >
      {top && <div>{top}</div>}
      <div>
        <h1 className="m-0 font-display text-[34px] font-bold tracking-[-0.03em]">{title}</h1>
        {subtitle && <div className="mt-1.5 text-sm text-muted-foreground">{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

/** Status chip shown on the dark panels. */
function Chip() {
  return (
    <span className="inline-flex h-[30px] items-center gap-2 whitespace-nowrap rounded-md bg-white/10 px-3 font-mono text-[11px] tracking-[0.06em]">
      <span className="au-live size-[7px] rounded-full bg-[#F5F5F5]" aria-hidden="true" />
      {window.location.host}
    </span>
  );
}

/** Logo for the dark brand panels: always the light-ink file. */
function DarkLogo({ size = 16 }: { size?: number }) {
  return <Wordmark size={size} tone="light" />;
}

/** Neutral beacons: nobody is signed in yet, so there is nothing to tell. */
const SIGN_IN_BEACONS = Array.from({ length: 9 }, (_, i) => ({
  id: String(i),
  title: '',
  token: '--auth-beacon',
  weight: 0.2 + ((i * 5) % 9) / 12,
  group: String(i % 3),
}));

function SignInGlobe() {
  return hasWebGL() ? <Globe dark items={SIGN_IN_BEACONS} className="h-[clamp(260px,46vh,480px)] w-full" /> : <AuthArt kind="vault" className="w-full max-w-[540px]" />;
}

function SplitShell({
  form,
  art = 'vault',
  hero = true,
  flip = false,
  topBar,
}: {
  form: React.ReactNode;
  art?: ArtKind;
  hero?: boolean;
  flip?: boolean;
  topBar?: React.ReactNode;
}) {
  return (
    <main className="grid min-h-screen grid-cols-1 bg-card text-foreground md:h-screen md:grid-cols-2">
      <div className={cn('min-w-0', flip && 'md:order-last')}>
        <section className="au-card relative flex min-h-[600px] flex-col justify-between overflow-hidden bg-panel p-8 text-white md:h-screen md:p-12">
          <div className="flex items-center justify-between gap-3">
            <DarkLogo />
            <Chip />
          </div>
          <div className="flex flex-1 items-center justify-center py-6">
            {/* The sign-in panel shows the globe over the drawn vault; without WebGL the drawing stays. */}
            {hero ? <SignInGlobe /> : <AuthArt kind={art} className="w-full max-w-[540px]" />}
          </div>
          {hero && (
<>
          <div className="flex max-w-[520px] flex-col gap-3">
            <div className="font-mono text-[11px] tracking-[0.1em] opacity-40">{t.heroes.signIn.eyebrow}</div>
            <h2 className="m-0 font-display text-[40px] font-bold leading-[1.02] tracking-[-0.035em]">{t.tagline}</h2>
            <p className="m-0 text-[14px] opacity-70">{t.heroes.signIn.body}</p>
          </div>
          <div className="mt-6 font-mono text-[11px] tracking-[0.06em] opacity-50">{t.footer(window.location.host)}</div>
</>
          )}
        </section>
      </div>
      <div className={cn('relative flex min-h-0 flex-col overflow-y-auto px-6 py-10 md:px-12', flip && 'md:order-first')}>
        {topBar && <div className="absolute left-6 top-6 md:left-12 md:top-8">{topBar}</div>}
        <div className="m-auto flex w-full justify-center">{form}</div>
      </div>
    </main>
  );
}

function FullShell({ form }: { form: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-card text-foreground">
      <header className="flex items-center justify-between gap-4 px-6 py-6 md:px-10">
        <Wordmark size={18} />
        <span className="inline-flex h-[30px] items-center gap-2 rounded-md bg-muted px-3 font-mono text-[11px] tracking-[0.06em] text-muted-foreground">
          <span className="au-live size-[7px] rounded-full bg-[rgb(var(--c-ok))]" aria-hidden="true" />
          {window.location.host}
        </span>
      </header>
      <div className="flex flex-1 items-center justify-center px-6 pb-10">
        <div className="flex w-full max-w-[420px] flex-col items-center gap-6 text-center">
          <AuthArt kind={ART_FOR.full} className="w-full max-w-[300px]" />
          <div className="w-full text-left">{form}</div>
        </div>
      </div>
    </main>
  );
}

function SideShell({ form }: { form: React.ReactNode }) {
  return (
    <main className="grid min-h-screen grid-cols-1 bg-card text-foreground lg:grid-cols-2">
      <section className="au-card relative flex flex-col justify-between overflow-hidden bg-panel p-8 text-white md:p-12 lg:h-screen">
        <div className="flex items-center justify-between gap-3">
          <DarkLogo />
          <Chip />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <AuthArt kind={ART_FOR.side} className="w-full max-w-[520px]" />
        </div>
        <div className="flex max-w-[520px] flex-col gap-3">
          <div className="font-mono text-[11px] tracking-[0.1em] opacity-40">{t.heroes.firstRun.eyebrow}</div>
          <h2 className="m-0 font-display text-[36px] font-bold leading-[1.08] tracking-[-0.03em]">
            {t.heroes.firstRun.title}
          </h2>
          <p className="m-0 text-[14px] opacity-70">{t.heroes.firstRun.body}</p>
        </div>
      </section>
      <aside className="flex min-h-0 flex-col overflow-y-auto bg-card px-8 py-10 md:px-12 lg:h-screen">
        <div className="m-auto flex w-full justify-center">{form}</div>
      </aside>
    </main>
  );
}

function SheetShell({ form }: { form: React.ReactNode }) {
  return (
    <main className="au-card dark flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-4 px-6 pt-6 md:px-10">
        <DarkLogo />
        <Chip />
      </header>
      <div className="flex flex-1 flex-wrap items-center justify-center gap-10 px-6 py-8">
        <AuthArt kind={ART_FOR.sheet} className="w-full max-w-[300px]" />
        <div className="flex w-full max-w-[360px] flex-col gap-3">
          <div className="font-mono text-[11px] tracking-[0.1em] opacity-40">{t.heroes.twoFactor.eyebrow}</div>
          <h2 className="m-0 font-display text-[30px] font-bold leading-[1.08] tracking-[-0.03em]">
            {t.heroes.twoFactor.title}
          </h2>
          <p className="m-0 text-[14px] opacity-70">{t.heroes.twoFactor.body}</p>
        </div>
      </div>
      <section className="mx-auto flex w-full max-w-[640px] flex-col gap-4 rounded-t-[28px] border border-b-0 border-border bg-card px-6 pb-8 pt-3 shadow-[0_-24px_60px_rgba(0,0,0,0.35)] md:px-12">
        <span aria-hidden="true" className="mx-auto h-[5px] w-11 rounded-full bg-[rgb(var(--bd2))]" />
        {form}
      </section>
    </main>
  );
}

function StackedShell({ form }: { form: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-card text-foreground">
      <header className="flex items-center justify-between gap-4 px-6 py-6 md:px-10">
        <Wordmark size={18} />
      </header>
      <div className="flex flex-1 items-center justify-center px-6 pb-10">
        <div className="w-full max-w-[500px] overflow-hidden rounded-[28px] border border-border bg-card shadow-[0_10px_30px_rgba(0,0,0,0.08)]">
          <div className="au-card flex flex-col gap-4 bg-panel p-6 text-white">
            <div className="flex items-center justify-between gap-3">
              <DarkLogo size={14} />
              <Chip />
            </div>
            <AuthArt kind={ART_FOR.stacked} className="mx-auto w-full max-w-[330px]" />
          </div>
          <div className="p-7 md:p-8">{form}</div>
        </div>
      </div>
    </main>
  );
}

function MailShell({ form }: { form: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-card text-foreground">
      <section className="au-card relative flex min-h-[44vh] flex-col items-center justify-between gap-6 overflow-hidden rounded-b-[32px] bg-panel px-6 pb-10 pt-6 text-white">
        <div className="flex w-full items-center justify-between gap-3">
          <DarkLogo />
          <Chip />
        </div>
        <AuthArt kind={ART_FOR.mail} className="w-full max-w-[380px]" />
      </section>
      <div className="flex flex-1 justify-center px-6 py-10">
        <div className="w-full max-w-[420px]">{form}</div>
      </div>
    </main>
  );
}

function DocumentShell({ form }: { form: React.ReactNode }) {
  return (
    <main className="grid min-h-screen grid-cols-1 bg-card text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,38%)]">
      <div className="flex min-h-0 flex-col overflow-y-auto px-8 py-10 md:px-14 lg:h-screen">
        <Wordmark size={18} />
        <div className="mt-8 w-full max-w-[680px]">{form}</div>
      </div>
      <aside className="au-card relative hidden flex-col justify-between overflow-hidden bg-panel p-10 text-white lg:flex lg:h-screen">
        <div className="flex items-center justify-between gap-3">
          <DarkLogo />
          <Chip />
        </div>
        <AuthArt kind={ART_FOR.document} className="w-full max-w-[400px] self-center" />
        <div className="font-mono text-[11px] tracking-[0.1em] opacity-40">{t.heroes.legal.eyebrow}</div>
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
