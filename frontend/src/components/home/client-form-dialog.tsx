import { Check, Plus, Trash2 } from '../icons';
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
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

const t = ui.home.clients.form;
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

/** Add or edit a client (screen 03, "Add client" dialog): name, code, contacts and private notes. */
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
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? '');
    setShortCode(initial?.shortCode ?? '');
    setContacts(initial?.contacts ?? []);
    setNotes(initial?.notes ?? '');
    setSubmitted(false);
    setServerError(null);
    // Filled when the dialog opens; a refetch while it is open must not replace typed text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const nameError = name.trim().length < 2 ? t.nameRequired : null;
  const codeError = SHORT_CODE.test(shortCode) ? null : t.shortCodeInvalid;

  // A row left completely empty is dropped on save, not an error.
  const contactErrors = contacts.map((c) =>
    isBlank(c) ? {} : { name: c.name.trim() ? undefined : t.contactNameRequired, email: !c.email.trim() || EMAIL.test(c.email.trim()) ? undefined : t.contactEmailInvalid },
  );
  const contactsOk = contactErrors.every((e) => !e.name && !e.email);
  const setContact = (i: number, patch: Partial<ClientContact>) => setContacts((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), shortCode, contacts: contacts.filter((c) => !isBlank(c)), notes: notes.trim() };
      return initial ? api.patch<Client>(`/clients/updateClient/${initial.id}`, body) : api.post<Client>('/clients/createClient', body);
    },
    onSuccess: (client) => {
      qc.invalidateQueries({ queryKey: ['clients'] });
      qc.invalidateQueries({ queryKey: ['engagements'] });
      toast.success(initial ? t.updated : t.created, client.name);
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
            if (!nameError && !codeError && contactsOk) save.mutate();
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

          <section aria-label={t.contacts} className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="m-0 text-[13px] font-medium">{t.contacts}</h3>
                <p className="m-0 text-xs text-muted-foreground">{t.contactsHint}</p>
              </div>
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
                <div key={i} className="flex items-start gap-2 rounded-lg border border-input p-3">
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
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t.removeContact(i + 1)} onClick={() => setContacts(contacts.filter((_, j) => j !== i))}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              );
            })}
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
