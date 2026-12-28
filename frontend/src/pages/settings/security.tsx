import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Eye, Pencil, Fingerprint, KeyRound, LogOut, Plus, ShieldCheck, TriangleAlert, Trash2 } from '../../components/icons';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { parseAgent } from '../../lib/device-info';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { Badge } from '../../components/ui/badge';
import { RevealReserve } from '../../components/ui/reveal-text';
import { Button } from '../../components/ui/button';
import { SectionCard } from '../../components/ui/card';
import { Masonry } from '../../components/ui/masonry';
import { Skeleton, TableSkeleton } from '../../components/ui/misc';
import { Sheet, SheetActions, SheetContent } from '../../components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table';
import { PagedRows } from '../../components/ui/table-pager';
import { EmptyState, ErrorState, Muted } from '../../components/page';
import { ChangePasswordDialog } from '../../components/settings/change-password-dialog';
import { DeleteAccountDialog, deleteScope } from '../../components/settings/delete-account-dialog';
import { AddPasskeyDialog } from '../../components/settings/add-passkey-dialog';
import { RecoveryCodesDialog } from '../../components/settings/recovery-codes-dialog';
import { TotpDisableDialog, TotpSetupDialog } from '../../components/settings/totp-dialogs';
import { useSession } from '../../providers/session.provider';
import { useToast } from '../../providers/toast.provider';
import { errorText, formatDate, formatDateTime } from './util';

// Settings → Security (user decision 2026-12-22): a checkup of how the account
// is protected, the sign-in methods (each row adds when none is set up, or opens
// its details in a bottom sheet with "add new" at the top right), the browsers
// signed in now, and the latest sign-ins.
const a = ui.settings.account.security;
const t = ui.settings.securityPage;

type Passkey = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
type SessionRow = {
  key: string;
  current: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  userAgent: string | null;
  ipAddress: string | null;
};
type MeDetails = {
  totpEnabled: boolean;
  totpEnabledAt: string | null;
  recoveryCodesRemaining: number;
  passkeyCount: number;
  activeSessions: number;
  previousLoginAt: string | null;
  previousLoginIp: string | null;
  previousLoginAgent: string | null;
  session: { createdAt: string; lastSeenAt: string; expiresAt: string; ipAddress: string | null } | null;
};

const ME_KEY = ['auth', 'sign-in'] as const;
const RECOVERY_LOW = 3;

const ip = (v: string | null | undefined) => (v ?? '').replace(/^::ffff:/, '');
function deviceName(ua: string | null | undefined): string {
  if (!ua) return t.sessions.unknownDevice;
  const { browser, os } = parseAgent(ua);
  return [browser, os].filter(Boolean).join(' · ') || t.sessions.unknownDevice;
}

export function SecuritySection() {
  const qc = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const toast = useToast();
  const { refresh, state } = useSession();
  const sessionMe = state.status === 'authed' ? state.me : null;

  const meQ = useQuery({ queryKey: ME_KEY, queryFn: () => api.get<MeDetails>('/auth/getCurrentUser'), staleTime: 0 });
  const passkeysQ = useQuery({ queryKey: ['passkeys'], queryFn: () => api.get<Passkey[]>('/auth/listPasskeys') });
  const sessionsQ = useQuery({ queryKey: ['sessions'], queryFn: () => api.get<SessionRow[]>('/auth/listSessions') });

  const me = meQ.data;
  const passkeys = passkeysQ.data ?? [];
  const sessions = sessionsQ.data ?? [];
  const others = sessions.filter((s) => !s.current).length;

  const [setupOpen, setSetupOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [twoFactorSheet, setTwoFactorSheet] = useState(false);
  const [passkeySheet, setPasskeySheet] = useState(false);
  const [recovery, setRecovery] = useState<{ open: boolean; codes: string[] | null }>({ open: false, codes: null });
  const [removing, setRemoving] = useState<Passkey | null>(null);
  const [endOthersOpen, setEndOthersOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const reloadMe = () => {
    void refresh();
    void qc.invalidateQueries({ queryKey: ME_KEY });
  };

  const removePasskey = useMutation({
    mutationFn: (id: string) => api.del(`/auth/deletePasskey/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['passkeys'] });
      void qc.invalidateQueries({ queryKey: ME_KEY });
      setRemoving(null);
      toast.success(a.passkeyRemoved);
    },
    onError: (e) => {
      setRemoving(null);
      toast.error(a.passkeyRemoveFailed, errorText(e));
    },
  });

  const endSession = useMutation({
    mutationFn: (key: string) => api.del(`/auth/revokeSession/${key}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['sessions'] });
      void qc.invalidateQueries({ queryKey: ME_KEY });
      toast.success(t.sessions.ended);
    },
    onError: (e) => toast.error(t.sessions.failed, errorText(e)),
  });

  const endOthers = useMutation({
    mutationFn: () => api.post<{ ended: number }>('/auth/revokeOtherSessions', {}),
    onSuccess: (r) => {
      setEndOthersOpen(false);
      void qc.invalidateQueries({ queryKey: ['sessions'] });
      void qc.invalidateQueries({ queryKey: ME_KEY });
      toast.success(t.sessions.endedOthers(r.ended));
    },
    onError: (e) => {
      setEndOthersOpen(false);
      toast.error(t.sessions.failed, errorText(e));
    },
  });

  return (
    <>
      {/* Masonry: each card is placed under the shortest column, so cards of
          different heights leave no holes (one column on narrow screens).
          This order makes the two columns end closest together. */}
      <Masonry minColumnWidth={380}>
          <CheckupCard key="checkup" me={me} passkeys={passkeysQ.isSuccess ? passkeys.length : undefined} others={sessionsQ.isSuccess ? others : undefined} />
      {/* Sign-in methods: Add when a method is not set up, View (bottom sheet) when it is. */}
      <SectionCard key="methods" title={t.methods.title} description={t.methods.description}>
        <div className="flex flex-col">
          <MethodRow
            icon={<KeyRound aria-hidden="true" />}
            title={t.methods.password}
            detail={t.methods.passwordDetail}
            onOpen={() => setPasswordOpen(true)}
            action={
              <Button aria-label={t.changePassword.open} variant="outline" size="icon-sm" onClick={() => setPasswordOpen(true)}>
                <Pencil aria-hidden="true" />
              </Button>
            }
          />
          <MethodRow
            icon={<ShieldCheck aria-hidden="true" />}
            title={a.twoFactor}
            detail={me ? me.totpEnabled ? <span className="text-state-ok">{a.twoFactorOn}</span> : a.twoFactorOff : null}
            action={
              !me ? null : me.totpEnabled ? (
                <Button aria-label={t.methods.view(a.twoFactor)} label={t.methods.viewShort} variant="outline" size="icon-sm" onClick={() => setTwoFactorSheet(true)}>
                  <Eye aria-hidden="true" />
                </Button>
              ) : (
                <Button aria-label={t.methods.add(a.twoFactor)} label={t.methods.addShort} size="icon-sm" onClick={() => setSetupOpen(true)}>
                  <Plus aria-hidden="true" />
                </Button>
              )
            }
          />
          <MethodRow
            icon={<Fingerprint aria-hidden="true" />}
            title={a.passkeys}
            detail={passkeysQ.isSuccess ? a.passkeyCount(passkeys.length) : null}
            action={
              !passkeysQ.isSuccess ? null : passkeys.length > 0 ? (
                <Button aria-label={t.methods.view(a.passkeys)} label={t.methods.viewShort} variant="outline" size="icon-sm" onClick={() => setPasskeySheet(true)}>
                  <Eye aria-hidden="true" />
                </Button>
              ) : (
                <Button aria-label={a.addPasskey} size="icon-sm" onClick={() => setAddOpen(true)}>
                  <Plus aria-hidden="true" />
                </Button>
              )
            }
          />
        </div>
      </SectionCard>
      <ActivityCard key="activity" me={me} loading={meQ.isLoading} />
        {/* Delete account: permanent, wipes every piece of data */}
        <SectionCard
          key="delete"
          title={t.deleteAccount.title}
          className="bg-[color-mix(in_srgb,rgb(var(--dest))_7%,rgb(var(--card)))] [--card-border:rgb(var(--dest)/0.22)]"
          description={deleteScope(sessionMe).card}
          action={
            <Button
              aria-label={t.deleteAccount.open}
              variant="destructive"
              size="icon-sm"
              disabled={!me}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          }
        />
      </Masonry>

      {/* Active sessions */}
      <SectionCard
        title={t.sessions.title}
        description={t.sessions.description}
        action={
          others > 0 ? (
            <Button aria-label={t.sessions.endOthers} variant="outline" size="icon-sm" onClick={() => setEndOthersOpen(true)}>
              <LogOut aria-hidden="true" />
            </Button>
          ) : undefined
        }
      >
        {sessionsQ.isLoading && <TableSkeleton rows={2} label={t.sessions.loading} />}
        {sessionsQ.isError && <ErrorState message={errorText(sessionsQ.error)} onRetry={() => void sessionsQ.refetch()} />}
        {sessions.length > 0 && (
          <PagedRows rows={sessions}>
            {(rows) => (
              <Table style={{ minWidth: 600 }}>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">{t.sessions.device}</TableHead>
                    <TableHead scope="col">{t.sessions.address}</TableHead>
                    <TableHead scope="col">{t.sessions.signedIn}</TableHead>
                    <TableHead scope="col">{t.sessions.lastActive}</TableHead>
                    <TableHead scope="col" className="row-actions-head">
                      <span className="sr-only">{t.sessions.actions}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((s) => (
                    <TableRow key={s.key}>
                      <TableHead scope="row">
                        <span className="flex flex-wrap items-center gap-2">
                          {deviceName(s.userAgent)}
                          {s.current && <Badge tone="ok">{t.sessions.current}</Badge>}
                        </span>
                      </TableHead>
                      <TableCell>
                        <span className="font-mono text-xs">{ip(s.ipAddress) || '—'}</span>
                      </TableCell>
                      <TableCell>
                        <Muted>{formatDateTime(s.createdAt)}</Muted>
                      </TableCell>
                      <TableCell>
                        <Muted>{formatDateTime(s.lastSeenAt)}</Muted>
                      </TableCell>
                      <TableCell className="row-actions text-right">
                        {!s.current && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t.sessions.end(deviceName(s.userAgent))} label={ui.common.actions.signOut}
                            loading={endSession.isPending && endSession.variables === s.key}
                            onClick={() => endSession.mutate(s.key)}
                          >
                            <LogOut aria-hidden="true" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </PagedRows>
        )}
      </SectionCard>


      {/* Two-factor details */}
      <Sheet open={twoFactorSheet} onOpenChange={setTwoFactorSheet}>
        {twoFactorSheet && me && (
          <SheetContent title={t.twoFactorSheet.title} description={t.twoFactorSheet.description}>
            <SheetActions>
              <Button aria-label={a.recoveryCodes} variant="outline" size="icon" onClick={() => setRecovery({ open: true, codes: null })}>
                <KeyRound aria-hidden="true" />
              </Button>
              <Button
                aria-label={t.methods.removeAuthenticator}
                variant="destructive"
                size="icon"
                onClick={() => {
                  setTwoFactorSheet(false);
                  setDisableOpen(true);
                }}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </SheetActions>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-3">
              <Fact label={t.twoFactorSheet.status} value={<Badge tone="ok">{t.twoFactorSheet.on}</Badge>} />
              {me.totpEnabledAt && <Fact label={t.twoFactorSheet.since} value={formatDateTime(me.totpEnabledAt)} />}
              <Fact label={t.twoFactorSheet.method} value={t.twoFactorSheet.methodValue} />
              <Fact
                label={t.twoFactorSheet.recoveryLeft}
                value={
                  <span className={cn('tabular-nums', me.recoveryCodesRemaining < RECOVERY_LOW && 'text-sev-high')}>
                    {me.recoveryCodesRemaining}
                  </span>
                }
              />
            </dl>
            <Muted>{t.twoFactorSheet.recoveryHint}</Muted>
          </SheetContent>
        )}
      </Sheet>

      {/* Passkey details */}
      <Sheet open={passkeySheet} onOpenChange={setPasskeySheet}>
        {passkeySheet && (
          <SheetContent title={t.passkeySheet.title} description={t.passkeySheet.description}>
            <SheetActions>
              <Button aria-label={t.passkeySheet.addNew} size="icon" onClick={() => setAddOpen(true)}>
                <Plus aria-hidden="true" />
              </Button>
            </SheetActions>
            {passkeysQ.isError && <ErrorState message={errorText(passkeysQ.error)} onRetry={() => void passkeysQ.refetch()} />}
            {passkeysQ.isSuccess && passkeys.length === 0 && <EmptyState title={a.passkeysEmpty} />}
            {passkeys.length > 0 && (
              <PagedRows rows={passkeys}>
                {(rows) => (
                  <Table style={{ minWidth: 520 }}>
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">{a.table.name}</TableHead>
                        <TableHead scope="col">{a.table.added}</TableHead>
                        <TableHead scope="col">{a.table.lastUsed}</TableHead>
                        <TableHead scope="col" className="w-12 text-right">
                          <span className="sr-only">{a.table.actions}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((pk) => (
                        <TableRow key={pk.id}>
                          <TableHead scope="row">{pk.name}</TableHead>
                          <TableCell>
                            <Muted>{formatDate(pk.createdAt)}</Muted>
                          </TableCell>
                          <TableCell>
                            <Muted>{pk.lastUsedAt ? formatDateTime(pk.lastUsedAt) : a.table.never}</Muted>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="destructive" size="icon-sm" aria-label={a.removePasskeyLabel(pk.name)} label={a.removePasskeyShort} onClick={() => setRemoving(pk)}>
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </PagedRows>
            )}
          </SheetContent>
        )}
      </Sheet>

      <DeleteAccountDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} totpEnabled={!!me?.totpEnabled} />

      <ChangePasswordDialog
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        onChanged={() => {
          void qc.invalidateQueries({ queryKey: ['sessions'] });
          void qc.invalidateQueries({ queryKey: ME_KEY });
        }}
      />
      <TotpSetupDialog
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        onEnabled={(codes) => {
          setSetupOpen(false);
          reloadMe();
          if (codes.length > 0) setRecovery({ open: true, codes });
        }}
      />
      <TotpDisableDialog open={disableOpen} onClose={() => setDisableOpen(false)} onDisabled={reloadMe} />
      <RecoveryCodesDialog
        open={recovery.open}
        initialCodes={recovery.codes}
        onClose={() => {
          setRecovery({ open: false, codes: null });
          void qc.invalidateQueries({ queryKey: ME_KEY });
        }}
      />
      <AddPasskeyDialog
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          void qc.invalidateQueries({ queryKey: ME_KEY });
        }}
      />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={removing ? a.removePasskeyTitle(removing.name) : ''}
        description={a.removePasskeyBody}
        confirmLabel={a.removePasskeyConfirm}
        cancelLabel={ui.common.actions.cancel}
        loading={removePasskey.isPending}
        onConfirm={() => removing && removePasskey.mutate(removing.id)}
      />
      <ConfirmDialog
        open={endOthersOpen}
        onOpenChange={setEndOthersOpen}
        title={t.sessions.endOthersTitle}
        description={t.sessions.endOthersBody}
        confirmLabel={t.sessions.endOthersConfirm}
        cancelLabel={ui.common.actions.cancel}
        loading={endOthers.isPending}
        onConfirm={() => endOthers.mutate()}
      />
    </>
  );
}

/** One sign-in method row: icon tile, title + state, one action on the right. */
function MethodRow({
  icon,
  title,
  detail,
  action,
  onOpen,
}: {
  icon: ReactNode;
  title: string;
  detail: ReactNode;
  action?: ReactNode;
  /** Makes the whole row clickable (the action button stays the keyboard target). */
  onOpen?: () => void;
}) {
  return (
    <div
      onClick={onOpen ? (e) => { if (!(e.target as HTMLElement).closest('button')) onOpen(); } : undefined}
      className={cn(
        'flex flex-wrap items-center gap-3.5 border-t border-border py-3.5 first:border-t-0 first:pt-0 last:pb-0',
        onOpen && '-mx-2 cursor-pointer rounded-lg px-2 transition-colors hover:bg-muted/60',
      )}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted [&_svg]:size-[18px]">{icon}</span>
      {/* The action floats right: the detail uses the full width below it. */}
      <div className="flow-root min-w-[160px] flex-1">
        {action && <RevealReserve className="float-right mb-1 ml-3 gap-2">{action}</RevealReserve>}
        <div className="font-medium">{title}</div>
        <div className="text-[13px] text-muted-foreground">{detail}</div>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{value}</dd>
    </div>
  );
}

/** Checklist of the account's protection, derived from what is set up now. */
function CheckupCard({ me, passkeys, others }: { me: MeDetails | undefined; passkeys: number | undefined; others: number | undefined }) {
  const c = t.checkup;
  if (!me || passkeys === undefined || others === undefined) {
    return (
      <SectionCard title={c.title} description={c.description}>
        <Skeleton className="h-[120px] rounded-xl" />
      </SectionCard>
    );
  }
  const items: Array<{ ok: boolean; text: string }> = [
    { ok: me.totpEnabled, text: me.totpEnabled ? c.twoFactorOk : c.twoFactorTodo },
    { ok: passkeys > 0, text: passkeys > 0 ? c.passkeyOk : c.passkeyTodo },
    me.totpEnabled
      ? {
          ok: me.recoveryCodesRemaining >= RECOVERY_LOW,
          text: me.recoveryCodesRemaining >= RECOVERY_LOW ? c.recoveryOk(me.recoveryCodesRemaining) : c.recoveryLow(me.recoveryCodesRemaining),
        }
      : { ok: false, text: c.recoveryNone },
    { ok: others === 0, text: others === 0 ? c.sessionsOk : c.sessionsTodo(others) },
  ];
  const done = items.filter((i) => i.ok).length;
  return (
    <SectionCard
      title={c.title}
      description={c.description}
      action={<Badge tone={done === items.length ? 'ok' : done >= items.length / 2 ? 'med' : 'high'}>{c.score(done, items.length)}</Badge>}
    >
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={done}
        aria-label={c.score(done, items.length)}
      >
        <div className="h-full origin-left rounded-full bg-primary transition-transform duration-500" style={{ transform: `scaleX(${done / items.length})` }} />
      </div>
      <ul className="m-stagger m-0 mt-3 flex list-none flex-col gap-2 p-0">
        {items.map((i) => (
          <li key={i.text} className="flex items-center gap-2.5 text-sm">
            {i.ok ? (
              <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-state-ok" />
            ) : (
              <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-sev-high" />
            )}
            <span className="sr-only">{i.ok ? c.done : c.todo}: </span>
            <span className={cn(!i.ok && 'font-medium')}>{i.text}</span>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/** This sign-in and the one before it. */
function ActivityCard({ me, loading }: { me: MeDetails | undefined; loading: boolean }) {
  const c = t.activity;
  const prev = me?.previousLoginAgent ? parseAgent(me.previousLoginAgent) : { browser: '', os: '' };
  return (
    <SectionCard title={c.title} description={c.description}>
      {loading || !me ? (
        <Skeleton className="h-[96px] rounded-xl" />
      ) : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {me.session && <Fact label={c.thisSignIn} value={formatDateTime(me.session.createdAt)} />}
          {me.session && <Fact label={c.sessionEnds} value={formatDateTime(me.session.expiresAt)} />}
          <Fact
            label={c.previous}
            value={me.previousLoginAt ? formatDateTime(me.previousLoginAt) : <span className="font-normal text-muted-foreground">{c.firstSignIn}</span>}
          />
          {me.previousLoginAt && prev.browser && <Fact label={c.previousBrowser} value={prev.browser} />}
          {me.previousLoginAt && prev.os && <Fact label={c.previousSystem} value={prev.os} />}
          {me.previousLoginAt && me.previousLoginIp && <Fact label={c.previousAddress} value={<span className="font-mono">{ip(me.previousLoginIp)}</span>} />}
        </dl>
      )}
    </SectionCard>
  );
}
