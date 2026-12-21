import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, Plus, ShieldCheck, Upload, UserRound, Check, Trash2, Eye, X } from '../../components/icons';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '../../components/ui/avatar';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { PasswordInput } from '../../components/password-input';
import { PasswordRules } from '../../components/password-rules';
import { newPasswordValid } from '../../lib/auth-form';
import { Select } from '../../components/ui/select';
import { Skeleton, TableSkeleton } from '../../components/ui/misc';
import { Textarea } from '../../components/ui/textarea';
import { ErrorState, Field, FieldGrid, Muted } from '../../components/page';
import { AddPasskeyDialog } from '../../components/settings/add-passkey-dialog';
import { RecoveryCodesDialog } from '../../components/settings/recovery-codes-dialog';
import { AvatarCropDialog } from '../../components/settings/avatar-crop-dialog';
import { AVATAR_ALLOWED_MIME, AVATAR_MAX_BYTES } from '@vapt/shared';
import { TotpDisableDialog, TotpSetupDialog } from '../../components/settings/totp-dialogs';
import { useSession } from '../../providers/session.provider';
import { useToast } from '../../providers/toast.provider';
import { errorText, formatDate, formatDateTime } from './util';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';

// Account (L06f): profile, sign-in methods and the session.
const t = ui.settings.account;

export function AccountSection() {
  return (
    <>
      <ProfileCard />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,360px),1fr))] items-start gap-5">
        <ChangePasswordCard />
        <SecurityCard />
      </div>
    </>
  );
}

// -------------------------------------------------------------- Profile

type Profile = {
  id: string;
  username: string;
  fullName?: string | null;
  displayName?: string | null;
  email?: string | null;
  jobTitle?: string | null;
  organisation?: string | null;
  phone?: string | null;
  timeZone?: string | null;
  reportSignature?: string | null;
  hasAvatar: boolean;
};

type Editable = Omit<Profile, 'id' | 'username' | 'hasAvatar'>;

/** IANA zones the browser knows; empty on engines without the API. */
function supportedTimeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  try {
    return intl.supportedValuesOf?.('timeZone') ?? [];
  } catch {
    return [];
  }
}

function ProfileCard() {
  const p = t.profile;
  const qc = useQueryClient();
  const sess = useSession();
  const toast = useToast();
  const [draft, setDraft] = useState<Editable>({});
  // Cache-buster seeded with time-of-mount so a stale ?v=0 isn't served from a
  // prior session's cache; bumps on each avatar upload below.
  const [avatarVersion, setAvatarVersion] = useState(() => Date.now());
  const [removeOpen, setRemoveOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const q = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get<Profile>('/profile/getProfile'),
  });

  useEffect(() => {
    if (!q.data) return;
    // Only hydrate editable fields; the server owns the rest.
    const { id: _id, username: _username, hasAvatar: _hasAvatar, ...editable } = q.data;
    setDraft(editable);
  }, [q.data]);

  const save = useMutation({
    mutationFn: () =>
      api.patch<Profile>('/profile/updateProfile', {
        fullName: draft.fullName,
        displayName: draft.displayName,
        email: draft.email,
        jobTitle: draft.jobTitle,
        organisation: draft.organisation,
        phone: draft.phone,
        timeZone: draft.timeZone,
        reportSignature: draft.reportSignature,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile'] });
      void sess.refresh();
      toast.success(p.saved);
    },
    onError: (e) => toast.error(p.saveFailed, errorText(e)),
  });

  // A picked photo waits here for cropping; the cropped square is uploaded.
  const [cropFile, setCropFile] = useState<File | null>(null);

  function pickPhoto(f: File) {
    const ext = f.name.toLowerCase().split('.').pop() ?? '';
    if (!AVATAR_ALLOWED_MIME.has(f.type) || !['png', 'jpg', 'jpeg'].includes(ext)) {
      toast.error(p.uploadFailed, p.photoWrongType);
      return;
    }
    if (f.size > AVATAR_MAX_BYTES) {
      toast.error(p.uploadFailed, p.photoTooLarge);
      return;
    }
    setCropFile(f);
  }

  const uploadAvatar = useMutation({
    mutationFn: ({ blob, name }: { blob: Blob; name: string }) => {
      const fd = new FormData();
      fd.append('file', blob, name);
      return api.upload<{ hasAvatar: boolean }>('/profile/uploadAvatar', fd);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile'] });
      setAvatarVersion((n) => n + 1);
      setCropFile(null);
      toast.success(p.uploaded);
    },
    onError: (e) => toast.error(p.uploadFailed, errorText(e)),
  });

  const removeAvatar = useMutation({
    mutationFn: () => api.del('/profile/deleteAvatar'),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile'] });
      setAvatarVersion((n) => n + 1);
      setRemoveOpen(false);
      toast.success(p.removed);
    },
    onError: (e) => {
      setRemoveOpen(false);
      toast.error(p.removeFailed, errorText(e));
    },
  });

  const zones = useMemo(() => {
    const list = supportedTimeZones();
    const current = draft.timeZone;
    return current && list.length > 0 && !list.includes(current) ? [current, ...list] : list;
  }, [draft.timeZone]);

  function set<K extends keyof Editable>(key: K, v: Editable[K]) {
    setDraft((prev) => ({ ...prev, [key]: v }));
  }

  if (q.isLoading) {
    return (
      <SectionCard title={p.title} description={p.description}>
        <div role="status" aria-label={p.loading} className="flex flex-col gap-4">
          <Skeleton className="h-[72px] w-[72px] rounded-2xl" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="grid grid-cols-2 gap-4">
              <Skeleton className="h-10 rounded-lg" />
              <Skeleton className="h-10 rounded-lg" />
            </div>
          ))}
        </div>
      </SectionCard>
    );
  }

  if (q.isError || !q.data) {
    return (
      <SectionCard title={p.title} description={p.description}>
        <ErrorState message={q.error ? errorText(q.error) : undefined} onRetry={() => void q.refetch()} />
      </SectionCard>
    );
  }

  const profile = q.data;

  return (
    <>
    <SectionCard
      title={p.title}
      description={p.description}
      action={
        <Button size="icon-sm" aria-label={p.save} loading={save.isPending} onClick={() => save.mutate()}>
          <Check aria-hidden="true" />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar className="size-[72px] rounded-2xl bg-muted text-muted-foreground">
            {profile.hasAvatar && (
              <AvatarImage src={`/api/profile/getAvatar?v=${avatarVersion}`} alt={p.photoAlt} />
            )}
            <AvatarFallback className="bg-muted">
              <UserRound aria-hidden="true" className="h-7 w-7" />
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="text-sm font-medium">{p.photo}</div>
            <span className="text-xs text-muted-foreground">{p.photoHint}</span>
            <input
              ref={fileRef}
              type="file"
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              className="hidden"
              aria-label={p.upload}
              tabIndex={-1}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickPhoto(f);
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={p.upload}
                loading={uploadAvatar.isPending}
                onClick={() => fileRef.current?.click()}
              >
                <Upload aria-hidden="true" />
              </Button>
              {profile.hasAvatar && (
                <Button aria-label={p.remove} variant="ghost" size="icon-sm" onClick={() => setRemoveOpen(true)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </div>

        <FieldGrid>
          <Field label={p.fullName} htmlFor="profile-full-name">
            <Input
              id="profile-full-name"
              value={draft.fullName ?? ''}
              placeholder={p.fullNamePlaceholder}
              onChange={(e) => set('fullName', e.target.value)}
            />
          </Field>
          <Field label={p.displayName} htmlFor="profile-display-name">
            <Input
              id="profile-display-name"
              value={draft.displayName ?? ''}
              placeholder={p.displayNamePlaceholder}
              onChange={(e) => set('displayName', e.target.value)}
            />
          </Field>
        </FieldGrid>

        <FieldGrid>
          <Field label={p.username} htmlFor="profile-username" hint={p.usernameHint}>
            <Input id="profile-username" value={profile.username} disabled readOnly />
          </Field>
          <Field label={p.email} htmlFor="profile-email" hint={p.emailHint}>
            <Input
              id="profile-email"
              type="email"
              value={draft.email ?? ''}
              placeholder={p.emailPlaceholder}
              onChange={(e) => set('email', e.target.value)}
            />
          </Field>
        </FieldGrid>

        <FieldGrid>
          <Field label={p.jobTitle} htmlFor="profile-job-title">
            <Input
              id="profile-job-title"
              value={draft.jobTitle ?? ''}
              placeholder={p.jobTitlePlaceholder}
              onChange={(e) => set('jobTitle', e.target.value)}
            />
          </Field>
          <Field label={p.organisation} htmlFor="profile-organisation">
            <Input
              id="profile-organisation"
              value={draft.organisation ?? ''}
              onChange={(e) => set('organisation', e.target.value)}
            />
          </Field>
        </FieldGrid>

        <FieldGrid>
          <Field label={p.phone} htmlFor="profile-phone">
            <Input
              id="profile-phone"
              type="tel"
              value={draft.phone ?? ''}
              onChange={(e) => set('phone', e.target.value)}
            />
          </Field>
          <Field label={p.timeZone} htmlFor="profile-time-zone">
            {zones.length > 0 ? (
              <Select
                id="profile-time-zone"
                value={draft.timeZone ?? ''}
                onChange={(e) => set('timeZone', e.target.value)}
              >
                <option value="">{p.timeZoneNone}</option>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                id="profile-time-zone"
                value={draft.timeZone ?? ''}
                placeholder={p.timeZonePlaceholder}
                onChange={(e) => set('timeZone', e.target.value)}
              />
            )}
          </Field>
        </FieldGrid>

        <Field label={p.signature} htmlFor="profile-signature" hint={p.signatureHint}>
          <Textarea
            id="profile-signature"
            rows={2}
            value={draft.reportSignature ?? ''}
            onChange={(e) => set('reportSignature', e.target.value)}
          />
        </Field>
      </div>

      <AvatarCropDialog
        file={cropFile}
        saving={uploadAvatar.isPending}
        onCancel={() => setCropFile(null)}
        onCropped={(blob, name) => uploadAvatar.mutate({ blob, name })}
      />
      <ConfirmDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        title={p.removeConfirmTitle}
        description={p.removeConfirmBody}
        confirmLabel={p.removeConfirm}
        cancelLabel={ui.common.actions.cancel}
        loading={removeAvatar.isPending}
        onConfirm={() => removeAvatar.mutate()}
      />
    </SectionCard>
    </>
  );
}

// Change password (signed in): current password, new password with live rules.
function ChangePasswordCard() {
  const toast = useToast();
  const p = t.password;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: () => api.post('/auth/changePassword', { currentPassword: current, password: next }),
    onSuccess: () => {
      setCurrent('');
      setNext('');
      setError(null);
      toast.success(p.done);
    },
    onError: (e) => setError(errorText(e)),
  });

  const canSubmit = current.length > 0 && newPasswordValid(next);

  return (
    <SectionCard title={p.title} description={p.description}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) change.mutate();
        }}
      >
        <Field label={p.current} htmlFor="change-current-password">
          <PasswordInput
            id="change-current-password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </Field>
        <Field label={p.next} htmlFor="change-new-password">
          <PasswordInput
            id="change-new-password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            aria-describedby="change-password-rules"
          />
        </Field>
        <PasswordRules password={next} id="change-password-rules" />
        {error && <Muted className="text-sev-critical">{error}</Muted>}
        <div>
          <Button size="icon" aria-label={p.submit} type="submit" loading={change.isPending} disabled={!canSubmit}>
            <Check aria-hidden="true" />
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}


// ------------------------------------------------------------- Security

type Passkey = { id: string; name: string; createdAt: string; lastUsedAt: string | null };

/** One sign-in method row: icon tile, title + state, actions on the right. */
function MethodRow({
  icon,
  title,
  detail,
  actions,
}: {
  icon: ReactNode;
  title: string;
  detail: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3.5 border-t border-border py-3.5 first:border-t-0 first:pt-0">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted [&_svg]:size-[18px]">
        {icon}
      </span>
      <div className="min-w-[160px] flex-1">
        <div className="font-medium">{title}</div>
        <div className="text-[13px] text-muted-foreground">{detail}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

function SecurityCard() {
  const s = t.security;
  const qc = useQueryClient();
  const toast = useToast();
  const { state, refresh } = useSession();
  const me = state.status === 'authed' ? state.me : undefined;
  const totpEnabled = !!me?.totpEnabled;

  const [setupOpen, setSetupOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  // `codes` is set when two-factor was just turned on: the API returns the
  // new recovery codes once and they go straight into the dialog.
  const [recovery, setRecovery] = useState<{ open: boolean; codes: string[] | null }>({
    open: false,
    codes: null,
  });
  const [removing, setRemoving] = useState<Passkey | null>(null);

  const passkeysQ = useQuery({
    queryKey: ['passkeys'],
    queryFn: () => api.get<Passkey[]>('/auth/listPasskeys'),
  });
  const passkeys = passkeysQ.data ?? [];

  const removePasskey = useMutation({
    mutationFn: (id: string) => api.del(`/auth/deletePasskey/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['passkeys'] });
      setRemoving(null);
      toast.success(s.passkeyRemoved);
    },
    onError: (e) => {
      setRemoving(null);
      toast.error(s.passkeyRemoveFailed, errorText(e));
    },
  });

  return (
    <SectionCard title={s.title} description={s.description}>
      <div className="flex flex-col">
        <MethodRow
          icon={<ShieldCheck aria-hidden="true" />}
          title={s.twoFactor}
          detail={
            totpEnabled ? <span className="text-state-ok">{s.twoFactorOn}</span> : s.twoFactorOff
          }
          actions={
            <>
              <Button aria-label={s.recoveryCodes} variant="outline" size="icon-sm" onClick={() => setRecovery({ open: true, codes: null })}>
                <Eye aria-hidden="true" />
              </Button>
              {totpEnabled ? (
                <Button aria-label={s.turnOff} variant="outline" size="icon-sm" onClick={() => setDisableOpen(true)}>
                  <X aria-hidden="true" />
                </Button>
              ) : (
                <Button aria-label={s.setUp} size="icon-sm" onClick={() => setSetupOpen(true)}>
                  <Plus aria-hidden="true" />
                </Button>
              )}
            </>
          }
        />
        <MethodRow
          icon={<Fingerprint aria-hidden="true" />}
          title={s.passkeys}
          detail={passkeysQ.isSuccess ? s.passkeyCount(passkeys.length) : null}
          actions={
            <Button aria-label={s.addPasskey} variant="outline" size="icon-sm" onClick={() => setAddOpen(true)}>
              <Plus aria-hidden="true" />
            </Button>
          }
        />
      </div>

      {passkeysQ.isLoading && <TableSkeleton rows={2} label={s.passkeysLoading} />}
      {passkeysQ.isError && (
        <ErrorState message={errorText(passkeysQ.error)} onRetry={() => void passkeysQ.refetch()} />
      )}
      {passkeys.length > 0 && (
        <Table style={{ minWidth: 520 }}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{s.table.name}</TableHead>
              <TableHead scope="col">{s.table.added}</TableHead>
              <TableHead scope="col">{s.table.lastUsed}</TableHead>
              <TableHead scope="col" className="row-actions-head">
                <span className="sr-only">{s.table.actions}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {passkeys.map((pk) => (
              <TableRow key={pk.id}>
                <TableHead scope="row">{pk.name}</TableHead>
                <TableCell>
                  <Muted>{formatDate(pk.createdAt)}</Muted>
                </TableCell>
                <TableCell>
                  <Muted>{pk.lastUsedAt ? formatDateTime(pk.lastUsedAt) : s.table.never}</Muted>
                </TableCell>
                <TableCell className="row-actions text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={s.removePasskeyLabel(pk.name)}
                    onClick={() => setRemoving(pk)}
                  >
                    {s.removePasskey}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <TotpSetupDialog
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        onEnabled={(codes) => {
          setSetupOpen(false);
          void refresh();
          if (codes.length > 0) setRecovery({ open: true, codes });
        }}
      />
      <TotpDisableDialog open={disableOpen} onClose={() => setDisableOpen(false)} onDisabled={() => void refresh()} />
      <RecoveryCodesDialog
        open={recovery.open}
        initialCodes={recovery.codes}
        onClose={() => setRecovery({ open: false, codes: null })}
      />
      <AddPasskeyDialog open={addOpen} onClose={() => setAddOpen(false)} />
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={removing ? s.removePasskeyTitle(removing.name) : ''}
        description={s.removePasskeyBody}
        confirmLabel={s.removePasskeyConfirm}
        cancelLabel={ui.common.actions.cancel}
        loading={removePasskey.isPending}
        onConfirm={() => removing && removePasskey.mutate(removing.id)}
      />
    </SectionCard>
  );
}

