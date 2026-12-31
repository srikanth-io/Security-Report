import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Copy, Download, RefreshCw, Check } from '../icons';
import { ui } from '@security-report/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { Alert } from '../ui/alert';
import { ConfirmDialog } from '../ui/alert-dialog';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Field } from '../page';
import { PasswordInput } from '../password-input';
import { useToast } from '../../providers/toast.provider';

// Recovery codes (L06i). The API stores hashes only, so codes can be shown
// once: right after two-factor is turned on (`initialCodes`) or after a new
// set is generated here. While codes are on screen the dialog only closes
// through Done, which needs the "I have saved these codes" box ticked.
const t = ui.settings.recovery;

export function RecoveryCodesDialog({
  open,
  initialCodes,
  onClose,
}: {
  open: boolean;
  initialCodes?: string[] | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCodes(initialCodes && initialCodes.length > 0 ? initialCodes : null);
      setSaved(false);
    } else {
      setCodes(null);
      setConfirmOpen(false);
    }
  }, [open, initialCodes]);

  useEffect(() => {
    if (confirmOpen) return;
    setPassword('');
    setError(null);
  }, [confirmOpen]);

  const generate = useMutation({
    mutationFn: () => api.post<{ codes: string[] }>('/auth/regenerateRecoveryCodes', { password }),
    onSuccess: (data) => {
      setCodes(data.codes);
      setSaved(false);
      setConfirmOpen(false);
      toast.success(t.generated);
    },
    onError: (e) => setError(codeToText(e instanceof ApiError ? e.code : 'HTTP_0', t.generateFailed)),
  });

  const locked = !!codes && !saved;

  async function copy() {
    if (!codes) return;
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      toast.success(t.copied);
    } catch {
      toast.error(t.copyFailed);
    }
  }

  function download() {
    if (!codes) return;
    const url = URL.createObjectURL(new Blob([codes.join('\n') + '\n'], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = t.fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v && !locked) onClose();
        }}
      >
        <DialogContent className="max-w-[480px]">
          <DialogHeader close={!codes}>
            <DialogTitle>{t.title}</DialogTitle>
            <DialogDescription>{t.description}</DialogDescription>
          </DialogHeader>

          {codes ? (
            <>
              <ul
                aria-label={t.list}
                className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-muted p-4 font-mono text-[13px]"
              >
                {codes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-3">
                <Button aria-label={t.copy} variant="outline" size="icon-sm" onClick={() => void copy()}>
                  <Copy aria-hidden="true" />
                </Button>
                <Button aria-label={t.download} variant="outline" size="icon-sm" onClick={download}>
                  <Download aria-hidden="true" />
                </Button>
                <Button aria-label={t.generate} variant="ghost" size="icon-sm" onClick={() => setConfirmOpen(true)}>
                  <RefreshCw aria-hidden="true" />
                </Button>
              </div>
              <Checkbox label={t.saved} checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            </>
          ) : (
            <>
              <Alert variant="info" title={t.hiddenTitle}>
                {t.hiddenBody}
              </Alert>
            </>
          )}

          <DialogFooter>
            {!codes && (
              <Button size="icon" aria-label={t.generate} onClick={() => setConfirmOpen(true)}>
                <RefreshCw aria-hidden="true" />
              </Button>
            )}
            {codes && (
              <Button size="icon" aria-label={t.done} disabled={!saved} onClick={onClose}>
                <Check aria-hidden="true" />
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t.confirmTitle}
        description={t.confirmBody}
        confirmLabel={t.confirm}
        cancelLabel={ui.common.actions.cancel}
        loading={generate.isPending}
        confirmDisabled={!password}
        onConfirm={() => generate.mutate()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (password && !generate.isPending) generate.mutate();
          }}
        >
          <Field label={t.password} htmlFor="recovery-password" error={error ?? undefined}>
            <PasswordInput
              id="recovery-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
            />
          </Field>
        </form>
      </ConfirmDialog>
    </>
  );
}
