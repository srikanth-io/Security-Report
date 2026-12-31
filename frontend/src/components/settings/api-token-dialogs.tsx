import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ui } from '@security-report/content';
import { api } from '../../lib/api';
import { aiAppSetup, type AiApp } from '../../lib/ai-apps';
import { claudeExtension, mcpAddress } from '../../lib/claude-extension';
import { downloadBlob } from '../../lib/transfer';
import { errorText, formatDate, formatDateTime } from '../../pages/settings/util';
import type { ApiToken } from './api-token-cards';
import { CopyField } from '../copy-field';
import { Check, Download, ExternalLink, Trash2 } from '../icons';
import { Field, FieldGrid } from '../page';
import { PasswordInput } from '../password-input';
import { Alert } from '../ui/alert';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

export type TokenScope = 'read' | 'write';
export type NewApiToken = { id: string; token: string; expiresAt: string };

const t = ui.settings.apiTokens;
const c = ui.settings.connect;

const NAME_MAX = 64;
const EXPIRY_DAYS = [1, 7, 30, 90, 180, 365];
const DEFAULT_EXPIRY = 90;
const FORM_ID = 'create-api-token-form';

/** Makes a token; the API asks for the password again (a wrong one counts toward lockout). */
export function CreateApiTokenDialog({
  open,
  app,
  onClose,
  onCreated,
}: {
  open: boolean;
  /** First step of connecting this AI app: named for it, and able to record findings. */
  app: AiApp | null;
  onClose: () => void;
  onCreated: (made: NewApiToken) => void;
}) {
  const f = app ? { ...t.create, ...c.form, title: c.form.title(c.apps[app].name) } : t.create;
  const [name, setName] = useState('');
  const [scope, setScope] = useState<TokenScope>('read');
  const [days, setDays] = useState(DEFAULT_EXPIRY);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(app ? c.apps[app].name : '');
      setScope(app ? 'write' : 'read');
      setDays(DEFAULT_EXPIRY);
      setPassword('');
      setError(null);
    }
  }, [open, app]);

  const create = useMutation({
    mutationFn: () => api.post<NewApiToken>('/auth/createApiToken', { name: name.trim(), scope, expiresInDays: days, password }),
    gcTime: 0, // the answer holds the token
    onSuccess: onCreated,
    onError: (e) => setError(errorText(e)),
  });

  const canSubmit = name.trim().length > 0 && password.length > 0 && !create.isPending;

  return (
    // Stays open while the token is being made: closing would hide the one time it is shown.
    <Dialog open={open} onOpenChange={(v) => !v && !create.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{f.title}</DialogTitle>
          <DialogDescription>{f.description}</DialogDescription>
        </DialogHeader>
        <form
          id={FORM_ID}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmit) return;
            setError(null);
            create.mutate();
          }}
        >
          <Field label={f.name} htmlFor="api-token-name">
            <Input id="api-token-name" autoFocus autoComplete="off" maxLength={NAME_MAX} placeholder={f.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <FieldGrid>
            <Field label={f.scope} htmlFor="api-token-scope" hint={f.scopeHint[scope]}>
              <Select id="api-token-scope" value={scope} onChange={(e) => setScope(e.target.value as TokenScope)}>
                <option value="read">{t.scopes.read}</option>
                <option value="write">{t.scopes.write}</option>
              </Select>
            </Field>
            <Field label={f.expiry} htmlFor="api-token-expiry">
              <Select id="api-token-expiry" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {EXPIRY_DAYS.map((n) => (
                  <option key={n} value={n}>
                    {f.days(n)}
                  </option>
                ))}
              </Select>
            </Field>
          </FieldGrid>
          <Field label={f.password} htmlFor="api-token-password">
            <PasswordInput
              id="api-token-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
            />
          </Field>
          {error && (
            <div role="alert" className="text-xs text-sev-critical">
              {error}
            </div>
          )}
        </form>
        <Alert variant="info" title={f.providerTitle}>
          {f.providerBody}
        </Alert>
        <DialogFooter>
          <Button size="icon" aria-label={f.submit} type="submit" form={FORM_ID} disabled={!canSubmit} loading={create.isPending}>
            <Check aria-hidden="true" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shows a new token. The server keeps only a hash, so this is the one time it can be read. */
export function ApiTokenDialog({ made, onClose }: { made: NewApiToken | null; onClose: () => void }) {
  const m = t.made;
  return (
    <Dialog open={!!made} onOpenChange={(open) => !open && onClose()}>
      {/* A stray click beside the dialog must not lose the token. */}
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{m.title}</DialogTitle>
          <DialogDescription>{made && m.body(formatDateTime(made.expiresAt))}</DialogDescription>
        </DialogHeader>
        <Field label={m.token} htmlFor="api-token-value">
          <CopyField id="api-token-value" value={made?.token ?? ''} copyLabel={m.copyToken} copied={m.tokenCopied} />
        </Field>
        <Field label={m.address} htmlFor="api-token-address" hint={m.addressHint}>
          <CopyField id="api-token-address" value={mcpAddress()} copyLabel={m.copyAddress} copied={m.addressCopied} />
        </Field>
      </DialogContent>
    </Dialog>
  );
}

/** How to add this app to one AI app with a new token. Like the dialog above, the one time it can be read. */
export function ConnectAppDialog({
  app,
  made,
  older,
  onRevoke,
  onClose,
}: {
  app: AiApp;
  made: NewApiToken | null;
  /** Tokens made for this app before; they work until deleted. */
  older: readonly ApiToken[];
  onRevoke: (token: ApiToken) => void;
  onClose: () => void;
}) {
  const m = c.made;
  const { name, paste, hint } = c.apps[app];
  const token = made?.token ?? '';
  const setup = aiAppSetup(app, token);
  // Claude on the web connects from its own servers, so only a public address works there.
  const online = app === 'claude' && window.location.protocol === 'https:';
  return (
    <Dialog open={!!made} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{m.title(name)}</DialogTitle>
          <DialogDescription>{made && m.body(formatDateTime(made.expiresAt))}</DialogDescription>
        </DialogHeader>
        {app === 'claude' && (
          <Field label={m.downloadLabel} htmlFor="connect-extension" hint={m.downloadHint}>
            <Button id="connect-extension" className="self-start" onClick={() => downloadBlob('security-reports-mcp.mcpb', claudeExtension())}>
              <Download aria-hidden="true" />
              {m.download}
            </Button>
          </Field>
        )}
        {setup.link && (
          <Field label={m.openLabel} htmlFor="connect-link" hint={m.openHint}>
            <Button asChild className="self-start">
              <a id="connect-link" href={setup.link}>
                <ExternalLink aria-hidden="true" />
                {m.open(name)}
              </a>
            </Button>
          </Field>
        )}
        {setup.showToken && (
          <Field label={t.made.token} htmlFor="connect-token">
            <CopyField id="connect-token" value={token} copyLabel={t.made.copyToken} copied={t.made.tokenCopied} />
          </Field>
        )}
        {setup.paste && (
          <Field label={paste} htmlFor="connect-paste" hint={hint}>
            <CopyField id="connect-paste" value={setup.paste} copyLabel={m.copy} copied={m.copied} />
          </Field>
        )}
        {online && (
          <Field label={m.online} htmlFor="connect-online" hint={m.onlineHint}>
            <CopyField id="connect-online" value={mcpAddress()} copyLabel={t.made.copyAddress} copied={t.made.addressCopied} />
          </Field>
        )}
        {older.length > 0 && (
          <section aria-labelledby="connect-older" className="flex flex-col gap-2">
            <h3 id="connect-older" className="text-[13px] font-medium text-muted-foreground">
              {m.older(name)}
            </h3>
            <ul className="card-scroll flex flex-col gap-2">
              {older.map((k) => (
                <li key={k.id} className="tile flex items-center gap-3 rounded-lg px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-medium">{k.name}</div>
                    <div className="text-xs text-muted-foreground">{m.olderDetail(formatDate(k.createdAt), k.lastUsedAt && formatDateTime(k.lastUsedAt))}</div>
                  </div>
                  <Button variant="destructive" size="icon-sm" aria-label={m.olderDelete(k.name, formatDate(k.createdAt))} label={t.revoke} onClick={() => onRevoke(k)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">{m.olderHint}</p>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
