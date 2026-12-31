import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check } from '../icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { newPasswordValid } from '../../lib/auth-form';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field } from '../page';
import { PasswordInput } from '../password-input';
import { PasswordRules } from '../password-rules';
import { useToast } from '../../providers/toast.provider';

const t = ui.settings.securityPage.changePassword;

/**
 * Change password (Settings → Security → Password): current password, new
 * password with the live rules, and a confirmation. The API checks the current
 * password (a wrong one counts toward lockout), keeps this session and signs
 * out every other one.
 */
export function ChangePasswordDialog({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged?: () => void }) {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCurrent('');
      setNext('');
      setConfirm('');
      setError(null);
    }
  }, [open]);

  const change = useMutation({
    mutationFn: () => api.post('/auth/changePassword', { currentPassword: current, password: next }),
    onSuccess: () => {
      toast.success(t.done);
      onChanged?.();
      onClose();
    },
    onError: (e) => setError(e instanceof ApiError ? codeToText(e.code) : codeToText('HTTP_0')),
  });

  const mismatch = confirm.length > 0 && confirm !== next;
  const same = next.length > 0 && next === current;
  const canSubmit = current.length > 0 && newPasswordValid(next) && confirm === next && !same;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <form
          id="change-password-form"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) change.mutate();
          }}
        >
          <Field label={t.current} htmlFor="change-current-password">
            <PasswordInput
              id="change-current-password"
              autoComplete="current-password"
              autoFocus
              value={current}
              onChange={(e) => {
                setCurrent(e.target.value);
                if (error) setError(null);
              }}
            />
          </Field>
          <Field label={t.next} htmlFor="change-new-password">
            <PasswordInput
              id="change-new-password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              aria-describedby="change-password-rules"
            />
          </Field>
          <PasswordRules password={next} id="change-password-rules" />
          <Field label={t.confirm} htmlFor="change-confirm-password">
            <PasswordInput
              id="change-confirm-password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-invalid={mismatch || undefined}
            />
          </Field>
          {(mismatch || same || error) && (
            <div role="alert" className="text-xs text-sev-critical">
              {error ?? (mismatch ? t.mismatch : t.sameAsCurrent)}
            </div>
          )}
        </form>
        <DialogFooter>
          <Button size="icon" aria-label={t.submit} type="submit" form="change-password-form" disabled={!canSubmit} loading={change.isPending}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
