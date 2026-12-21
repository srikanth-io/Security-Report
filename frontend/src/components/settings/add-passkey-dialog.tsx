import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, KeyRound, X } from '../icons';
import { startRegistration } from '@simplewebauthn/browser';
import { ui } from '@vapt/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Field } from '../page';
import { useToast } from '../../providers/toast.provider';

// Add a passkey (L06j): name it, then the browser runs the WebAuthn prompt.
const t = ui.settings.passkey;

type RegisterStart = {
  challengeId: string;
  options: Parameters<typeof startRegistration>[0];
  passkeyName: string;
};

export function AddPasskeyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setName('');
      setError(null);
    }
  }, [open]);

  const register = useMutation({
    mutationFn: async (passkeyName: string) => {
      // The API returns an envelope; startRegistration wants only the
      // WebAuthn options. The challengeId rides back with the finish call
      // so the server can find the pending challenge.
      const envelope = await api.post<RegisterStart>('/auth/startPasskeyRegistration', { name: passkeyName });
      const credential = await startRegistration(envelope.options);
      return api.post('/auth/finishPasskeyRegistration', {
        challengeId: envelope.challengeId,
        name: passkeyName,
        response: credential,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['passkeys'] });
      toast.success(t.added);
      onClose();
    },
    onError: (e) => {
      setError(codeToText(e instanceof ApiError ? e.code : 'WEBAUTHN_ERROR', t.failed));
    },
  });

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.nameRequired);
      return;
    }
    setError(null);
    register.mutate(trimmed);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !register.isPending && onClose()}>
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label={t.name} htmlFor="passkey-name" hint={t.nameHint} error={error ?? undefined}>
            <Input
              id="passkey-name"
              autoFocus
              maxLength={80}
              value={name}
              placeholder={t.namePlaceholder}
              aria-invalid={!!error || undefined}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
            />
          </Field>
          <div className="flex items-start gap-3 rounded-xl bg-muted px-4 py-3.5">
            <Fingerprint aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold">{t.noteTitle}</div>
              <div className="text-[13px] text-muted-foreground">{t.noteBody}</div>
            </div>
          </div>
          <DialogFooter>
            <Button size="icon" aria-label={ui.common.actions.cancel} type="button" variant="outline" disabled={register.isPending} onClick={onClose}>
              <X aria-hidden="true" />
            </Button>
            <Button type="submit" size="icon" aria-label={t.submit} loading={register.isPending}>
              <KeyRound aria-hidden="true" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
