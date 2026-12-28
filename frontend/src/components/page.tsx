import * as React from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronLeft, FileText, Lock, RefreshCw, ArrowLeft, ArrowRight } from './icons';
import { ui } from '@vapt/content';
import { cn } from '../lib/utils';
import { Card } from './ui/card';
import { CardSlotCtx } from './ui/action-slot';
import { Alert } from './ui/alert';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { CountUp } from './ui/count-up';
import { RevealReserve } from './ui/reveal-text';
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from './ui/breadcrumb';

// Layout pieces shared by every signed-in screen. A screen file should hold
// layout and data wiring only; the look lives here and in components/ui.

/** Back button (LC48): outline, chevron-left, names the real parent. */
export function BackButton({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md border border-input bg-card pl-2.5 pr-3.5 text-[13px] font-semibold text-foreground no-underline"
    >
      <ChevronLeft aria-hidden="true" className="h-[15px] w-[15px]" />
      {children}
    </Link>
  );
}

/** A breadcrumb step: plain text, or a label with the route it opens. */
export type Crumb = string | { label: string; to?: string };

// Top-level sections link automatically when passed as their plain label.
const SECTION_ROUTES: Record<string, string> = {
  [ui.common.crumbs.home]: '/',
  [ui.common.crumbs.dashboard]: '/',
  [ui.common.crumbs.engagements]: '/engagements',
  [ui.common.crumbs.clients]: '/clients',
  [ui.common.crumbs.library]: '/library',
  [ui.common.crumbs.checklists]: '/checklists',
  [ui.common.crumbs.settings]: '/settings',
};

/**
 * The line under the navbar: optional back button, then the breadcrumb.
 * Top-level destinations pass only `crumbs`; every sub-page passes `back`.
 * Every step but the current page is a link; hovering one draws an underline.
 */
export function PageTrail({
  back,
  crumbs,
}: {
  back?: { to: string; label: string };
  crumbs: Crumb[];
}) {
  const items = crumbs
    .map((c) => (typeof c === 'string' ? { label: c, to: SECTION_ROUTES[c] } : c))
    .filter((c) => !!c.label);
  return (
    <div className="flex flex-wrap items-center gap-3 pt-[18px]">
      {back && <BackButton to={back.to}>{back.label}</BackButton>}
      {/* The breadcrumb sits on a small light chip, only as wide as its text. On a phone the back button is enough. */}
      <Breadcrumb className={cn("surface flex min-h-[34px] w-fit max-w-full items-center rounded-md px-3 py-1", back && "max-sm:hidden")}>
        <BreadcrumbList>
          {items.map((c, i) => {
            const current = i === items.length - 1;
            return (
              <BreadcrumbItem key={`${i}-${c.label}`}>
                {i > 0 && <BreadcrumbSeparator />}
                {current ? (
                  <BreadcrumbPage>{c.label}</BreadcrumbPage>
                ) : c.to ? (
                  <Link
                    to={c.to}
                    className="relative text-muted-foreground no-underline transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:rounded-full after:bg-current after:transition-transform after:duration-300 hover:text-foreground hover:opacity-100 hover:after:scale-x-100 focus-visible:text-foreground focus-visible:after:scale-x-100"
                  >
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </BreadcrumbItem>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}

/** Page title block: Space Grotesk 24px title, muted subtitle, actions right. */
export function PageHeader({
  title,
  subtitle,
  actions,
  size = 'md',
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  size?: 'md' | 'lg' | 'sm';
}) {
  const Tag = size === 'sm' ? 'h2' : 'h1';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-[1_1_260px]">
        <Tag
          className={cn(
            'm-0 font-display',
            size === 'lg' && 'text-[length:var(--fs-hero)] font-bold leading-tight tracking-[-0.03em]',
            size === 'md' && 'text-[length:var(--fs-title)] font-semibold leading-tight tracking-[-0.01em]',
            size === 'sm' && 'text-lg font-semibold',
          )}
        >
          {title}
        </Tag>
        {subtitle && (
          <div className={cn('text-muted-foreground', size === 'sm' ? 'text-[13px]' : 'text-sm')}>{subtitle}</div>
        )}
      </div>
      {/* Room for the widest hover name is kept, so opening one never re-wraps the title. */}
      {actions && <RevealReserve className="flex-wrap gap-3">{actions}</RevealReserve>}
    </div>
  );
}

/** Vertical stack of page blocks with the standard 16px gap. */
export function Stack({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex min-w-0 flex-col gap-[var(--section-gap)]', className)} {...props} />;
}

/** Stat card (LC28): label, big Space Grotesk number, small note. */
export function StatCard({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <Card className="p-card" data-tilt="7">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="tilt-pop break-words font-display text-[length:var(--fs-stat)] font-bold leading-[1.2]">
        {typeof value === 'number' ? <CountUp value={value} /> : value}
      </div>
      {note && <div className="text-xs text-muted-foreground">{note}</div>}
    </Card>
  );
}

/** Empty state (LC26): icon, what is missing, one or two actions. */
export function EmptyState({
  icon,
  title,
  body,
  actions,
  size = 'md',
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  actions?: React.ReactNode;
  size?: 'md' | 'lg';
}) {
  return (
    <div
      data-icon-trigger
      data-tilt="3"
      className={cn(
        'group/empty flex flex-col items-center gap-3 rounded-2xl border border-dashed border-input bg-card text-center',
        // Hovering anywhere on the empty state plays the icon's own animation.
        size === 'lg' ? 'px-8 py-14' : 'p-8',
      )}
    >
      {/* A stack of glass plates that turns with the pointer, the icon on top. */}
      <span className={cn('plates text-muted-foreground', size === 'lg' ? 'size-20 [&_svg]:size-8' : 'size-16 [&_svg]:size-7')}>
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span>{icon ?? <FileText aria-hidden="true" />}</span>
      </span>
      <div className={size === 'lg' ? 'font-display text-lg font-semibold' : 'font-medium'}>{title}</div>
      {body && <div className="max-w-[380px] text-sm text-muted-foreground">{body}</div>}
      {actions && <div className="flex flex-wrap items-center justify-center gap-3">{actions}</div>}
    </div>
  );
}

/**
 * Error state for a list or form that failed to load. Retry sits at the top
 * right of the card it is in, or of the message when there is no card title.
 */
export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const slot = React.useContext(CardSlotCtx);
  const retry = onRetry && (
    <Button aria-label={ui.common.actions.retry} variant="outline" size="icon-sm" onClick={onRetry}>
      <RefreshCw aria-hidden="true" />
    </Button>
  );
  return (
    <>
      <Alert variant="error" title={ui.common.state.loadFailedTitle} className="w-full" action={slot === undefined && retry}>
        {message ?? ui.common.state.loadFailedBody}
      </Alert>
      {slot && retry && createPortal(retry, slot)}
    </>
  );
}

/** Key value list (LC40). Rows with an empty value are left out. */
export function KeyValueList({
  rows,
  className,
}: {
  rows: Array<{ label: string; value: React.ReactNode; mono?: boolean }>;
  className?: string;
}) {
  const shown = rows.filter((r) => r.value !== null && r.value !== undefined && r.value !== '');
  if (shown.length === 0) return null;
  return (
    <dl className={cn('m-0 flex flex-col gap-2', className)}>
      {shown.map((r) => (
        <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <dt className="text-[13px] text-muted-foreground">{r.label}</dt>
          <dd className={cn('m-0 min-w-0 max-w-full break-words text-right', r.mono && 'font-mono text-[13px]')}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Locked banner (LC39): shown on every screen of an issued round. */
export function LockedBanner({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-xl bg-state-ok/[0.12] px-3.5 py-2.5 text-state-ok">
      <Lock aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span className="min-w-[200px] flex-1 text-sm">{children}</span>
      {actions && <RevealReserve className="gap-2.5">{actions}</RevealReserve>}
    </div>
  );
}

/**
 * Form field: visible label above, control, then helper or error text.
 * Pass the control as children and give it the same `id` as `htmlFor`.
 *
 * `action` is a right-aligned slot in the label row — used e.g. for the
 * "Forgot password?" link next to the Password label.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  action,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const messageId = `${htmlFor}-message`;
  // The control itself says it is wrong and which text explains it, so a
  // screen reader reads both. A wrapper around the control is left alone.
  const control =
    (error || hint) && React.isValidElement<React.AriaAttributes & { id?: string }>(children) && children.props.id === htmlFor
      ? React.cloneElement(children, {
          'aria-invalid': children.props['aria-invalid'] ?? (error ? true : undefined),
          'aria-describedby': children.props['aria-describedby'] ?? messageId,
        })
      : children;
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {action ? (
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={htmlFor}>{label}</Label>
          <span className="text-xs leading-none">{action}</span>
        </div>
      ) : (
        <Label htmlFor={htmlFor}>{label}</Label>
      )}
      {control}
      {error ? (
        <div role="alert" id={messageId} className="text-xs text-sev-critical">
          {error}
        </div>
      ) : (
        hint && <div id={messageId} className="text-xs text-muted-foreground">{hint}</div>
      )}
    </div>
  );
}

/** Two-column field grid used inside form cards; one column on phones. */
export function FieldGrid({ cols = 2, className, ...props }: React.HTMLAttributes<HTMLDivElement> & { cols?: 2 | 3 | 4 }) {
  const c = { 2: 'grid-cols-1 sm:grid-cols-2', 3: 'grid-cols-2 sm:grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[cols];
  return <div className={cn('grid gap-4', c, className)} {...props} />;
}

/** Monospace text for codes, IDs, vectors, hashes, hosts and commands. */
export function Mono({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('font-mono text-[13px]', className)} {...props} />;
}

/** Secondary 13px text. */
export function Muted({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('text-[13px] text-muted-foreground', className)} {...props} />;
}

/** Pagination footer (LC13): "Showing x of y" + Previous / Next. */
export function Pager({
  shown,
  total,
  page,
  pageCount,
  onPage,
}: {
  shown: number;
  total: number;
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Muted>{ui.common.state.showing(shown, total)}</Muted>
      {pageCount > 1 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button aria-label={ui.common.actions.previous} variant="outline" size="icon-sm" disabled={page <= 0} onClick={() => onPage(page - 1)}>
            <ArrowLeft aria-hidden="true" />
          </Button>
          <Button aria-label={ui.common.actions.next} variant="outline" size="icon-sm" disabled={page >= pageCount - 1} onClick={() => onPage(page + 1)}>
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Wordmark: the animated Security.Report logo. Its ink follows the app theme,
 * not the system one (an <img> SVG only sees prefers-color-scheme, so the logo
 * went dark on a dark page when Windows was light, and the reverse): there are
 * two files, dark ink (public/security-report-logo.svg) and light ink
 * (security-report-logo-light.svg). `tone="light"` is for the always-dark
 * sign-in panels.
 */
export function Wordmark({ size = 18, tone = 'auto' }: { size?: number; tone?: 'auto' | 'light' }) {
  const img = (src: string, className: string, hidden: boolean) => (
    <img
      src={src}
      alt={hidden ? '' : ui.common.brand.first + ui.common.brand.second}
      aria-hidden={hidden || undefined}
      width={Math.round(size * 7.36 * 1.6)}
      height={Math.round(size * 1.6)}
      className={cn('h-auto select-none', className)}
      style={{ height: size * 1.6, width: 'auto' }}
      draggable={false}
    />
  );
  if (tone === 'light') return img('/security-report-logo-light.svg', 'block', false);
  return (
    <>
      {img('/security-report-logo.svg', 'block dark:hidden', false)}
      {img('/security-report-logo-light.svg', 'hidden dark:block', true)}
    </>
  );
}

/**
 * Page frame: trail (back button + breadcrumb) then the content column.
 * `header` is for the engagement header card, which sits between the two.
 */
export function Page({
  back,
  crumbs,
  header,
  children,
}: {
  back?: { to: string; label: string };
  crumbs: Crumb[];
  header?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageTrail back={back} crumbs={crumbs} />
      {header && <div className="pt-[var(--section-gap)]">{header}</div>}
      {/* Each top-level block rises in after the one above it. */}
      <div className={cn('m-stagger flex flex-col gap-[var(--section-gap)] pb-9', header ? 'pt-[var(--section-gap)]' : 'pt-5')}>{children}</div>
    </>
  );
}
