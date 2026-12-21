import { Check, X } from '../../components/icons';
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import type { Client } from '../../lib/types';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Alert } from '../ui/alert';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field, FieldGrid } from '../page';
import { useToast } from '../../providers/toast.provider';

const t = ui.home.clients.form;
const SHORT_CODE = /^[A-Z0-9]{2,8}$/;

/** Add or edit a client (screen 03, "Add client" dialog). */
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
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? '');
    setShortCode(initial?.shortCode ?? '');
    setSubmitted(false);
    setServerError(null);
  }, [open, initial?.id, initial?.name, initial?.shortCode]);

  const nameError = name.trim().length < 2 ? t.nameRequired : null;
  const codeError = SHORT_CODE.test(shortCode) ? null : t.shortCodeInvalid;

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), shortCode };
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
            if (!nameError && !codeError) save.mutate();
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
          {serverError && <Alert variant="error" title={serverError} />}
          <DialogFooter>
            <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={onClose}>
              <X aria-hidden="true" />
            </Button>
            <Button type="submit" size="icon" aria-label={t.save} loading={save.isPending}>
              <Check aria-hidden="true" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
