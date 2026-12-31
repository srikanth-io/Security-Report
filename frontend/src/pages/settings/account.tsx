import { useKeptDraft } from '../../lib/kept-draft';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, UserRound, Check, Trash2, Eye } from '../../components/icons';
import { ui } from '@security-report/content';
import { emailError } from '../../lib/auth-form';
import { api } from '../../lib/api';
import { ConfirmDialog } from '../../components/ui/alert-dialog';
import { Button } from '../../components/ui/button';
import { RevealText } from '../../components/ui/reveal-text';
import { Avatar, AvatarFallback, AvatarImage } from '../../components/ui/avatar';
import { PaletteCard } from '../../components/settings/palette-card';
import { SectionCard } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/misc';
import { Textarea } from '../../components/ui/textarea';
import { ErrorState, Field, FieldGrid } from '../../components/page';
import { AvatarCropDialog } from '../../components/settings/avatar-crop-dialog';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '../../components/ui/dialog';
import { AVATAR_ALLOWED_MIME, AVATAR_MAX_BYTES } from '@security-report/shared';
import { useSession } from '../../providers/session.provider';
import { useToast } from '../../providers/toast.provider';
import { errorText } from './util';
import { countries, dialCode, joinPhone, splitPhone, DEFAULT_COUNTRY } from '../../lib/phone';
import { currentZoneName, timeZoneOptions } from '../../lib/time-zones';

// Account (L06f): the profile. Sign-in methods and sessions live in Settings → Security.
const t = ui.settings.account;

export function AccountSection() {
  return (
    <>
      <ProfileCard />
      <PaletteCard />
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
  // Phone is stored as one string ("+91 98765 43210"); edited as country + number.
  const [phone, setPhone] = useState({ region: DEFAULT_COUNTRY, number: '' });
  const fileRef = useRef<HTMLInputElement | null>(null);

  const q = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get<Profile>('/profile/getProfile'),
  });

  const kept = useKeptDraft({
    key: 'profile',
    ready: !!q.data,
    value: { draft, phone },
    restore: (v) => {
      setDraft(v.draft);
      setPhone(v.phone);
    },
  });

  useEffect(() => {
    if (!q.data) return;
    // Only hydrate editable fields; the server owns the rest.
    const { id: _id, username: _username, hasAvatar: _hasAvatar, ...editable } = q.data;
    const stored = {
      draft: { ...editable, timeZone: editable.timeZone ? currentZoneName(editable.timeZone) : editable.timeZone },
      phone: splitPhone(editable.phone),
    };
    setDraft(stored.draft);
    setPhone(stored.phone);
    kept.saved(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);

  const save = useMutation({
    mutationFn: () =>
      api.patch<Profile>('/profile/updateProfile', {
        fullName: draft.fullName,
        displayName: draft.displayName,
        email: draft.email,
        jobTitle: draft.jobTitle,
        organisation: draft.organisation,
        phone: joinPhone(phone.region, phone.number) || null,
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
  const [viewOpen, setViewOpen] = useState(false);

  function pickPhoto(f: File) {
    const ext = f.name.toLowerCase().split('.').pop() ?? '';
    if (!AVATAR_ALLOWED_MIME.has(f.type) || !['png', 'jpg', 'jpeg', 'gif'].includes(ext)) {
      toast.error(p.uploadFailed, p.photoWrongType);
      return;
    }
    if (f.size > AVATAR_MAX_BYTES) {
      toast.error(p.uploadFailed, p.photoTooLarge);
      return;
    }
    // A GIF is saved as picked: cropping draws one frame on a canvas and
    // would stop the animation. The round avatar crops it to the centre.
    if (f.type === 'image/gif') {
      uploadAvatar.mutate({ blob: f, name: 'avatar.gif' });
      return;
    }
    setCropFile(f);
  }

  const uploadAvatar = useMutation({
    mutationFn: async ({ blob, name }: { blob: Blob; name: string }) => {
      const fd = new FormData();
      fd.append('file', blob, name);
      const up = toast.upload(name, blob.size);
      try {
        const res = await api.upload<{ hasAvatar: boolean }>('/profile/uploadAvatar', fd, up.progress);
        up.done(p.uploaded);
        return res;
      } catch (e) {
        up.fail(p.uploadFailed, errorText(e));
        throw e;
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile'] });
      setAvatarVersion((n) => n + 1);
      setCropFile(null);
    },
  });

  const removeAvatar = useMutation({
    mutationFn: () => api.del('/profile/deleteAvatar'),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile'] });
      setAvatarVersion((n) => n + 1);
      setRemoveOpen(false);
      setViewOpen(false);
      toast.success(p.removed);
    },
    onError: (e) => {
      setRemoveOpen(false);
      toast.error(p.removeFailed, errorText(e));
    },
  });

  const zones = useMemo(() => timeZoneOptions(draft.timeZone), [draft.timeZone]);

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
  // Needed to sign in, so it can be changed but not cleared.
  const emailMsg = draft.email === undefined ? undefined : emailError(draft.email ?? '');

  return (
    <>
      <SectionCard
        title={p.title}
        description={p.description}
        action={
          <Button size="icon-sm" aria-label={p.save} loading={save.isPending} disabled={!!emailMsg} onClick={() => save.mutate()}>
            <Check aria-hidden="true" />
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* The photo is the control: with no photo, hovering shows an upload
              icon and a click picks a file; with one, a click opens it large
              with upload and delete (user decision 2026-12-22). */}
            <button
              type="button"
              aria-label={profile.hasAvatar ? p.view : p.upload}
              disabled={uploadAvatar.isPending}
              onClick={() => (profile.hasAvatar ? setViewOpen(true) : fileRef.current?.click())}
              data-reveal=""
              className="group/photo group/rv flex shrink-0 cursor-pointer items-center rounded-2xl border-0 bg-transparent p-0 text-sm font-medium text-foreground"
            >
              <span className="relative size-[72px] shrink-0 overflow-hidden rounded-2xl">
                <Avatar className="size-full rounded-2xl bg-muted text-muted-foreground">
                  {profile.hasAvatar && (
                    <AvatarImage src={`/api/profile/getAvatar?v=${avatarVersion}`} alt={p.photoAlt} />
                  )}
                  <AvatarFallback>
                    <UserRound aria-hidden="true" className="h-7 w-7" />
                  </AvatarFallback>
                </Avatar>
                <span
                  aria-hidden="true"
                  className={
                    "absolute inset-0 grid place-items-center rounded-2xl bg-foreground/45 text-background opacity-0 backdrop-blur-[1px] transition-opacity duration-200 group-hover/photo:opacity-100 group-focus-visible/photo:opacity-100" +
                    (uploadAvatar.isPending ? " opacity-100" : "")
                  }
                >
                  {profile.hasAvatar ? <Eye className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
                </span>
              </span>
              <RevealText textClassName="pl-3">{profile.hasAvatar ? p.view : p.upload}</RevealText>
            </button>
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="text-sm font-medium">{p.photo}</div>
              <span className="text-xs text-muted-foreground">{p.photoHint}</span>
              <input
                ref={fileRef}
                type="file"
                accept=".png,.jpg,.jpeg,.gif,image/png,image/jpeg,image/gif"
                className="hidden"
                aria-label={p.upload}
                tabIndex={-1}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) pickPhoto(f);
                  e.target.value = '';
                }}
              />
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
            <Field label={p.username} htmlFor="profile-username">
              <Input id="profile-username" value={profile.username} disabled readOnly />
            </Field>
            <Field label={p.email} htmlFor="profile-email" error={emailMsg}>
              <Input
                id="profile-email"
                type="email"
                aria-invalid={!!emailMsg || undefined}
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
              <div className="flex gap-2">
                <Select
                  aria-label={p.phoneCountry}
                  className="w-[112px] shrink-0"
                  // The field shows the country code and dial code (IN +91); the list names each country.
                  display={(region) => `${region} +${dialCode(region)}`}
                  value={phone.region}
                  onChange={(e) => setPhone((v) => ({ ...v, region: e.target.value }))}
                >
                  {countries().map((c) => (
                    <option key={c.region} value={c.region}>
                      {`+${c.dial} ${c.name} (${c.region})`}
                    </option>
                  ))}
                </Select>
                <Input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  className="min-w-0 flex-1"
                  placeholder={p.phonePlaceholder(dialCode(phone.region))}
                  value={phone.number}
                  onChange={(e) => setPhone((v) => ({ ...v, number: e.target.value.replace(/[^\d\s()-]/g, '') }))}
                />
              </div>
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
                    <option key={z.value} value={z.value}>
                      {z.label}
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

        <Dialog open={viewOpen && profile.hasAvatar} onOpenChange={setViewOpen}>
          <DialogContent className="max-w-[440px]">
            <DialogHeader>
              <DialogTitle>{p.photo}</DialogTitle>
              <DialogDescription>{p.photoHint}</DialogDescription>
            </DialogHeader>
            <img
              src={`/api/profile/getAvatar?v=${avatarVersion}`}
              alt={p.photoAlt}
              className="aspect-square w-full rounded-2xl bg-muted object-cover"
            />
            <DialogFooter>
              <Button
                variant="outline"
                size="icon"
                aria-label={p.upload}
                loading={uploadAvatar.isPending}
                onClick={() => fileRef.current?.click()}
              >
                <Upload aria-hidden="true" />
              </Button>
              <Button variant="destructive" size="icon" aria-label={p.remove} onClick={() => setRemoveOpen(true)}>
                <Trash2 aria-hidden="true" />
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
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
      </SectionCard >
    </>
  );
}
