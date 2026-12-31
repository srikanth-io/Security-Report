import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from '../icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Field } from '../page';
import { PasswordInput } from '../password-input';
import { useSession, type Me } from '../../providers/session.provider';
import { useToast } from '../../providers/toast.provider';

const t = ui.settings.securityPage.deleteAccount;

/** What deleting this account takes with it. */
export const deleteScope = (me: Me | null) => (me?.role === 'owner' ? t.owner : t.member);

/**
 * Permanent account deletion (Settings → Security). Asks for the password, the
 * second factor when two-factor is on, and the word DELETE. The only owner of a
 * company takes its data with them; anyone else leaves it to their colleagues.
 */
export function DeleteAccountDialog({ open, onClose, totpEnabled }: { open: boolean; onClose: () => void; totpEnabled: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { refresh, state } = useSession();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setCode('');
      setConfirm('');
      setError(null);
    }
  }, [open]);

  const del = useMutation({
    mutationFn: () => {
      const c = code.trim();
      const second = !totpEnabled || !c ? {} : /^\d{6}$/.test(c) ? { totp: c } : { recoveryCode: c };
      return api.post('/auth/deleteAccount', { password, confirm: confirm.trim(), ...second });
    },
    onSuccess: async () => {
      toast.success(t.done);
      onClose();
      qc.clear();
      navigate('/', { replace: true });
      await refresh();
    },
    onError: (e) => setError(e instanceof ApiError ? codeToText(e.code) : codeToText('HTTP_0')),
  });

  const canSubmit = password.length > 0 && (!totpEnabled || code.trim().length > 0) && confirm.trim() === t.confirmWord;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !del.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.dialogTitle}</DialogTitle>
          <DialogDescription>{deleteScope(state.status === 'authed' ? state.me : null).dialog}</DialogDescription>
        </DialogHeader>
        <form
          id="delete-account-form"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) del.mutate();
          }}
        >
          <Field label={t.password} htmlFor="delete-account-password">
            <PasswordInput
              id="delete-account-password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
            />
          </Field>
          {totpEnabled && (
            <Field label={t.code} htmlFor="delete-account-code" hint={t.codeHint}>
              <Input
                id="delete-account-code"
                mono
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={64}
              />
            </Field>
          )}
          <Field label={t.confirm} htmlFor="delete-account-confirm">
            <Input id="delete-account-confirm" mono autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t.confirmWord} />
          </Field>
          {error && (
            <div role="alert" className="text-xs text-sev-critical">
              {error}
            </div>
          )}
        </form>
        <DialogFooter>
          <Button size="icon" variant="destructive" aria-label={t.submit} type="submit" form="delete-account-form" disabled={!canSubmit} loading={del.isPending}>
            <Trash2 aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
