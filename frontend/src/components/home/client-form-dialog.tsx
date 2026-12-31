import { useKeptDraft } from '../../lib/kept-draft';
import { Check, Plus, Trash2, Upload, X } from '../icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import type { Client, ClientContact } from '../../lib/types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Alert } from '../ui/alert';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field, FieldGrid } from '../page';
import { useToast } from '../../providers/toast.provider';
import { ClientLogo } from '../client-logo';

const t = ui.home.clients.form;
const LOGO_MAX_BYTES = 5 * 1024 * 1024;
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const WEBSITE = /^https?:\/\/\S+$/i;
const COLOUR = /^#[0-9a-fA-F]{6}$/;

/** The profile fields stored as plain text, in form order. */
const PROFILE_KEYS = ['legalName', 'registrationNo', 'address', 'website', 'email', 'phone', 'brandColor', 'reportDisclaimer', 'reportFooter'] as const;
type ProfileKey = (typeof PROFILE_KEYS)[number];
type Profile = Record<ProfileKey, string>;
const SectionHead = ({ title, hint }: { title: string; hint?: string }) => (
  <div>
    <h3 className="m-0 text-[13px] font-medium">{title}</h3>
    {hint && <p className="m-0 text-xs text-muted-foreground">{hint}</p>}
  </div>
);
const profileOf = (c?: Client): Profile =>
  Object.fromEntries(PROFILE_KEYS.map((k) => [k, c?.[k] ?? ''])) as Profile;
const SHORT_CODE = /^[A-Z0-9]{2,8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_CONTACTS = 20;
const EMPTY_CONTACT: ClientContact = { name: '', role: '', email: '', phone: '' };
const CONTACT_FIELDS = [
  { key: 'name', label: t.contactName, max: 120 },
  { key: 'role', label: t.contactRole, max: 120 },
  { key: 'email', label: t.contactEmail, max: 254 },
  { key: 'phone', label: t.contactPhone, max: 40 },
] as const;
const isBlank = (c: ClientContact) => CONTACT_FIELDS.every((f) => !c[f.key].trim());

/**
 * Add or edit a client (screen 03, "Add client" dialog). A client is a
 * company the organisation holds data for: name and code, logo, company
 * profile, web and contact details, contacts, report branding and private
 * notes. The logo is uploaded after the client is saved.
 */
export function ClientFormDialog({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial?: Client;
  onClose: () => void;
  onSaved?: (client: Client) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [contacts, setContacts] = useState<ClientContact[]>([]);
  const [notes, setNotes] = useState('');
  const [profile, setProfile] = useState<Profile>(profileOf());
  // Logo: a picked file to upload, or the stored one marked for removal.
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const preview = useMemo(() => (logoFile ? URL.createObjectURL(logoFile) : null), [logoFile]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? '');
    setShortCode(initial?.shortCode ?? '');
    setContacts(initial?.contacts ?? []);
    setNotes(initial?.notes ?? '');
    setProfile(profileOf(initial));
    setLogoFile(null);
    setLogoRemoved(false);
    setLogoError(null);
    setSubmitted(false);
    setServerError(null);
    // Filled when the dialog opens; a refetch while it is open must not replace typed text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  // The logo is a file, so it has to be picked again.
  useKeptDraft({
    key: `client:${initial?.id ?? 'new'}`,
    open,
    value: { name, shortCode, contacts, notes, profile },
    restore: (v) => {
      setName(v.name);
      setShortCode(v.shortCode);
      setContacts(v.contacts);
      setNotes(v.notes);
      setProfile(v.profile);
    },
  });

  const nameError = name.trim().length < 2 ? t.nameRequired : null;
  const codeError = SHORT_CODE.test(shortCode) ? null : t.shortCodeInvalid;

  // A row left completely empty is dropped on save, not an error.
  const contactErrors = contacts.map((c) =>
    isBlank(c) ? {} : { name: c.name.trim() ? undefined : t.contactNameRequired, email: !c.email.trim() || EMAIL.test(c.email.trim()) ? undefined : t.contactEmailInvalid },
  );
  const contactsOk = contactErrors.every((e) => !e.name && !e.email);
  const setContact = (i: number, patch: Partial<ClientContact>) => setContacts((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const set = (k: ProfileKey) => (e: { target: { value: string } }) => setProfile((p) => ({ ...p, [k]: e.target.value }));
  const websiteError = profile.website.trim() && !WEBSITE.test(profile.website.trim()) ? t.websiteInvalid : null;
  const emailError = profile.email.trim() && !EMAIL.test(profile.email.trim()) ? t.contactEmailInvalid : null;
  const colourError = profile.brandColor.trim() && !COLOUR.test(profile.brandColor.trim()) ? t.brandColorInvalid : null;
  const profileOk = !websiteError && !emailError && !colourError;

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type) || !/\.(png|jpe?g|webp)$/i.test(file.name)) return setLogoError(t.logoType);
    if (file.size > LOGO_MAX_BYTES) return setLogoError(t.logoTooLarge);
    setLogoError(null);
    setLogoFile(file);
    setLogoRemoved(false);
  };
  const showStored = !!initial?.hasLogo && !logoRemoved && !logoFile;

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        name: name.trim(),
        shortCode,
        contacts: contacts.filter((c) => !isBlank(c)),
        notes: notes.trim(),
        // Blank fields are sent empty, which clears them.
        ...Object.fromEntries(PROFILE_KEYS.map((k) => [k, profile[k].trim()])),
      };
      const client = initial
        ? await api.patch<Client>(`/clients/updateClient/${initial.id}`, body)
        : await api.post<Client>('/clients/createClient', body);
      // The logo goes after the client exists; a failure here keeps the saved client.
      let logoFailed = false;
      try {
        if (logoFile) {
          const fd = new FormData();
          fd.append('file', logoFile, logoFile.name);
          // The saved (or failed) message below reports the result.
          const up = toast.upload(logoFile.name, logoFile.size);
          await api.upload(`/clients/uploadClientLogo/${client.id}`, fd, up.progress).finally(up.close);
        } else if (logoRemoved && initial?.hasLogo) {
          await api.del(`/clients/deleteClientLogo/${client.id}`);
        }
      } catch {
        logoFailed = true;
      }
      return { client, logoFailed };
    },
    onSuccess: ({ client, logoFailed }) => {
      qc.invalidateQueries({ queryKey: ['clients'] });
      qc.invalidateQueries({ queryKey: ['client'] });
      qc.invalidateQueries({ queryKey: ['engagements'] });
      qc.invalidateQueries({ queryKey: ['engagement'] });
      if (logoFailed) toast.error(t.logoFailed, client.name);
      else toast.success(initial ? t.updated : t.created, client.name);
      onSaved?.(client);
      onClose();
    },
    onError: (e) => {
      setServerError(codeToText(e instanceof ApiError ? e.code : null, t.saveFailed));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{initial ? t.editTitle : t.addTitle}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
            setServerError(null);
            if (!nameError && !codeError && contactsOk && profileOk) save.mutate();
          }}
        >
          <FieldGrid className="max-sm:grid-cols-1">
            <Field label={t.name} htmlFor="client-name" error={submitted && nameError}>
              <Input
                id="client-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.namePlaceholder}
                aria-invalid={submitted && !!nameError}
                autoFocus
              />
            </Field>
            <Field
              label={t.shortCode}
              htmlFor="client-short-code"
              hint={t.shortCodeHint}
              error={submitted && codeError}
            >
              <Input
                id="client-short-code"
                mono
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value.toUpperCase())}
                placeholder={t.shortCodePlaceholder}
                maxLength={8}
                aria-invalid={submitted && !!codeError}
              />
            </Field>
          </FieldGrid>

          <Field label={t.logo} htmlFor="client-logo" hint={logoError ? undefined : t.logoHint} error={logoError}>
            <div className="flex items-center gap-3">
              <ClientLogo
                size="lg"
                client={{ id: initial?.id ?? '', name, shortCode: shortCode || '—', hasLogo: showStored, updatedAt: initial?.updatedAt }}
                src={preview ?? undefined}
              />
              <input
                ref={fileInput}
                id="client-logo"
                type="file"
                accept={['.png', '.jpg', '.jpeg', '.webp', ...LOGO_TYPES].join(',')}
                className="hidden"
                onChange={(e) => {
                  pickLogo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={showStored || logoFile ? t.replaceLogo : t.uploadLogo}
                onClick={() => fileInput.current?.click()}
              >
                <Upload aria-hidden="true" />
              </Button>
              {(showStored || logoFile) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.removeLogo}
                  label={ui.common.actions.remove}
                  onClick={() => {
                    setLogoFile(null);
                    setLogoRemoved(true);
                    setLogoError(null);
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          </Field>

          <section aria-label={t.company} className="flex flex-col gap-2.5">
            <SectionHead title={t.company} hint={t.companyHint} />
            <FieldGrid className="max-sm:grid-cols-1">
              <Field label={t.legalName} htmlFor="client-legal">
                <Input id="client-legal" maxLength={200} placeholder={t.legalNamePlaceholder} value={profile.legalName} onChange={set('legalName')} />
              </Field>
              <Field label={t.registrationNo} htmlFor="client-reg">
                <Input id="client-reg" mono maxLength={80} value={profile.registrationNo} onChange={set('registrationNo')} />
              </Field>
            </FieldGrid>
            <Field label={t.address} htmlFor="client-address">
              <Textarea id="client-address" rows={2} maxLength={500} value={profile.address} onChange={set('address')} />
            </Field>
          </section>

          <section aria-label={t.web} className="flex flex-col gap-2.5">
            <SectionHead title={t.web} />
            <FieldGrid className="max-sm:grid-cols-1">
              <Field label={t.website} htmlFor="client-website" error={submitted && websiteError}>
                <Input id="client-website" type="url" maxLength={300} placeholder={t.websitePlaceholder} value={profile.website} onChange={set('website')} aria-invalid={submitted && !!websiteError} />
              </Field>
              <Field label={t.email} htmlFor="client-email" error={submitted && emailError}>
                <Input id="client-email" type="email" maxLength={200} placeholder={t.emailPlaceholder} value={profile.email} onChange={set('email')} aria-invalid={submitted && !!emailError} />
              </Field>
              <Field label={t.phone} htmlFor="client-phone">
                <Input id="client-phone" type="tel" maxLength={40} value={profile.phone} onChange={set('phone')} />
              </Field>
            </FieldGrid>
          </section>

          <section aria-label={t.contacts} className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <SectionHead title={t.contacts} hint={t.contactsHint} />
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={t.addContact}
                disabled={contacts.length >= MAX_CONTACTS}
                onClick={() => setContacts([...contacts, EMPTY_CONTACT])}
              >
                <Plus aria-hidden="true" />
              </Button>
            </div>
            {contacts.map((c, i) => {
              const errors = submitted ? contactErrors[i] : {};
              return (
                <div key={i} className="flex items-start gap-2 tile rounded-lg p-3">
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                    {CONTACT_FIELDS.map((f) => {
                      const error = f.key === 'name' ? errors.name : f.key === 'email' ? errors.email : undefined;
                      return (
                        <div key={f.key} className="min-w-0">
                          <Input
                            aria-label={t.contactOf(f.label, i + 1)}
                            placeholder={f.label}
                            type={f.key === 'email' ? 'email' : f.key === 'phone' ? 'tel' : 'text'}
                            maxLength={f.max}
                            value={c[f.key]}
                            aria-invalid={!!error}
                            onChange={(e) => setContact(i, { [f.key]: e.target.value })}
                          />
                          {error && (
                            <div role="alert" className="mt-1 text-xs text-sev-critical">
                              {error}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t.removeContact(i + 1)} label={ui.common.actions.remove} onClick={() => setContacts(contacts.filter((_, j) => j !== i))}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              );
            })}
          </section>

          <section aria-label={t.branding} className="flex flex-col gap-2.5">
            <SectionHead title={t.branding} hint={t.brandingHint} />
            <Field label={t.brandColor} htmlFor="client-colour" hint={t.brandColorHint} error={submitted && colourError}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={t.brandColorPick}
                  className="h-9 w-11 shrink-0 cursor-pointer rounded-md border-0 bg-field p-1"
                  value={COLOUR.test(profile.brandColor.trim()) ? profile.brandColor.trim().toLowerCase() : '#3D4A2F'}
                  onChange={set('brandColor')}
                />
                <Input
                  id="client-colour"
                  mono
                  className="max-w-[9rem]"
                  maxLength={7}
                  placeholder="#3D4A2F"
                  value={profile.brandColor}
                  onChange={set('brandColor')}
                  aria-invalid={submitted && !!colourError}
                />
                {profile.brandColor && (
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t.brandColorClear} label={ui.common.dates.clear} onClick={() => setProfile((p) => ({ ...p, brandColor: '' }))}>
                    <X aria-hidden="true" />
                  </Button>
                )}
              </div>
            </Field>
            <Field label={t.footer} htmlFor="client-footer" hint={t.footerHint}>
              <Input id="client-footer" maxLength={160} value={profile.reportFooter} onChange={set('reportFooter')} />
            </Field>
            <Field label={t.disclaimer} htmlFor="client-disclaimer" hint={t.disclaimerHint}>
              <Textarea id="client-disclaimer" rows={3} maxLength={4000} value={profile.reportDisclaimer} onChange={set('reportDisclaimer')} />
            </Field>
          </section>

          <Field label={t.notes} htmlFor="client-notes" hint={t.notesHint}>
            <Textarea
              id="client-notes"
              rows={3}
              maxLength={4000}
              placeholder={t.notesPlaceholder}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          {serverError && <Alert variant="error" title={serverError} />}
          <DialogFooter>
            <Button type="submit" size="icon" aria-label={t.save} loading={save.isPending}>
              <Check aria-hidden="true" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
