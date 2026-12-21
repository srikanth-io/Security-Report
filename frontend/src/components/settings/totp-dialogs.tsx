import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Copy, X, Check } from '../icons';
import QRCode from 'qrcode';
import { ui } from '@vapt/content';
import { api, ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Label } from '../ui/label';
import { Skeleton } from '../ui/misc';
import { OtpInput } from '../otp-input';
import { useToast } from '../../providers/toast.provider';

const errorText = (e: unknown, fallback: string) =>
  e instanceof ApiError ? codeToText(e.code, fallback) : fallback;

type Setup = { otpauthUri: string; secret: string };

/**
 * Set up two-factor (L06h): QR code, the key for typing by hand, then the
 * 6-digit code. On success the API returns a fresh set of recovery codes,
 * handed to `onEnabled` so the caller can show them once.
 */
export function TotpSetupDialog({
  open,
  onClose,
  onEnabled,
}: {
  open: boolean;
  onClose: () => void;
  onEnabled: (recoveryCodes: string[]) => void;
}) {
  const t = ui.settings.totpSetup;
  const toast = useToast();
  const [data, setData] = useState<Setup | null>(null);
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setData(null);
      setCode('');
      setQr('');
      setError(null);
      return;
    }
    let cancelled = false;
    api
      .post<Setup>('/auth/setupTwoFactor', {})
      .then(async (r) => {
        if (cancelled) return;
        setData(r);
        const dataUrl = await QRCode.toDataURL(r.otpauthUri, { width: 240, margin: 1 });
        if (!cancelled) setQr(dataUrl);
      })
      .catch((e) => {
        if (cancelled) return;
        toast.error(t.setupFailed, e instanceof ApiError ? codeToText(e.code) : undefined);
        onClose();
      });
    return () => {
      cancelled = true;
    };
  }, [open]); // runs once per open; toast and onClose are stable enough here

  const verify = useMutation({
    // The secret ties the verification to the setup call, so a hijacked
    // session cannot bind a different authenticator.
    mutationFn: () =>
      api.post<{ ok: true; recoveryCodes: string[] }>('/auth/verifyTwoFactor', {
        secret: data?.secret,
        code,
      }),
    onSuccess: (resp) => {
      toast.success(t.enabled);
      onEnabled(resp.recoveryCodes ?? []);
    },
    onError: (e) => {
      setError(errorText(e, t.verifyFailed));
      setCode('');
    },
  });

  async function copyKey() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.secret);
      toast.success(t.keyCopied);
    } catch {
      toast.error(t.copyFailed);
    }
  }

  const ready = code.length === 6 && !!data?.secret;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-5">
          {qr ? (
            <img src={qr} alt={t.qrAlt} className="h-[168px] w-[168px] rounded-xl bg-white p-2" />
          ) : (
            <Skeleton className="h-[168px] w-[168px] rounded-xl" />
          )}
          <div className="flex min-w-[180px] flex-1 flex-col gap-1.5">
            <div className="text-sm font-medium">{t.cantScan}</div>
            <span className="text-[13px] text-muted-foreground">{t.enterByHand}</span>
            {data ? (
              <div className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-[13px]">{data.secret}</div>
            ) : (
              <Skeleton className="h-9 rounded-lg" />
            )}
            <div>
              <Button aria-label={t.copyKey} variant="outline" size="icon-sm" disabled={!data} onClick={() => void copyKey()}>
                <Copy aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label asChild>
            <div>{t.code}</div>
          </Label>
          <OtpInput
            value={code}
            invalid={!!error}
            onChange={(v) => {
              setCode(v);
              if (error) setError(null);
            }}
          />
          {error && (
            <div role="alert" className="text-xs text-sev-critical">
              {error}
            </div>
          )}
        </div>

        <Alert variant="info" title={t.nextTitle}>
          {t.nextBody}
        </Alert>

        <DialogFooter>
          <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
          <Button size="icon" aria-label={t.submit} disabled={!ready} loading={verify.isPending} onClick={() => verify.mutate()}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Turn two-factor off: confirmed with a current code from the authenticator. */
export function TotpDisableDialog({
  open,
  onClose,
  onDisabled,
}: {
  open: boolean;
  onClose: () => void;
  onDisabled: () => void;
}) {
  const t = ui.settings.totpDisable;
  const toast = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCode('');
      setError(null);
    }
  }, [open]);

  const disable = useMutation({
    mutationFn: () => api.post('/auth/disableTwoFactor', { code }),
    onSuccess: () => {
      toast.success(t.disabled);
      onDisabled();
      onClose();
    },
    onError: (e) => {
      setError(errorText(e, t.failed));
      setCode('');
    },
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-[440px]">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label asChild>
            <div>{t.code}</div>
          </Label>
          <OtpInput
            autoFocus
            value={code}
            invalid={!!error}
            onChange={(v) => {
              setCode(v);
              if (error) setError(null);
            }}
          />
          {error && (
            <div role="alert" className="text-xs text-sev-critical">
              {error}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button size="icon" aria-label={ui.common.actions.cancel} variant="outline" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
          <Button size="icon" aria-label={t.submit}
            variant="destructive"
            disabled={code.length !== 6}
            loading={disable.isPending}
            onClick={() => disable.mutate()}
          >
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
