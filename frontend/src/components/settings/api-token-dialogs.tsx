import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { claudeCodeCommand, claudeExtension, mcpAddress } from '../../lib/claude-extension';
import { downloadBlob } from '../../lib/transfer';
import { errorText, formatDateTime } from '../../pages/settings/util';
import { CopyField } from '../copy-field';
import { Check, Download } from '../icons';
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
const c = ui.settings.claude;

const NAME_MAX = 64;
const EXPIRY_DAYS = [1, 7, 30, 90, 180, 365];
const DEFAULT_EXPIRY = 90;
const FORM_ID = 'create-api-token-form';

/** Makes a token; the API asks for the password again (a wrong one counts toward lockout). */
export function CreateApiTokenDialog({
  open,
  claude,
  onClose,
  onCreated,
}: {
  open: boolean;
  /** First step of connecting Claude: named for it, and able to record findings. */
  claude: boolean;
  onClose: () => void;
  onCreated: (made: NewApiToken) => void;
}) {
  const f = claude ? { ...t.create, ...c.form } : t.create;
  const [name, setName] = useState('');
  const [scope, setScope] = useState<TokenScope>('read');
  const [days, setDays] = useState(DEFAULT_EXPIRY);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(claude ? c.tokenName : '');
      setScope(claude ? 'write' : 'read');
      setDays(DEFAULT_EXPIRY);
      setPassword('');
      setError(null);
    }
  }, [open, claude]);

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

/** The ways to add this app to Claude with a new token. Like the dialog above, the one time it can be read. */
export function ConnectClaudeDialog({ made, onClose }: { made: NewApiToken | null; onClose: () => void }) {
  const m = c.made;
  const token = made?.token ?? '';
  // Claude on the web connects from its own servers, so only a public address works there.
  const online = window.location.protocol === 'https:';
  return (
    <Dialog open={!!made} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{m.title}</DialogTitle>
          <DialogDescription>{made && m.body(formatDateTime(made.expiresAt))}</DialogDescription>
        </DialogHeader>
        <Field label={m.desktop} htmlFor="claude-extension" hint={m.desktopHint}>
          <Button id="claude-extension" className="self-start" onClick={() => downloadBlob('vapt-report-manager.mcpb', claudeExtension())}>
            <Download aria-hidden="true" />
            {m.download}
          </Button>
        </Field>
        <Field label={t.made.token} htmlFor="claude-token">
          <CopyField id="claude-token" value={token} copyLabel={t.made.copyToken} copied={t.made.tokenCopied} />
        </Field>
        <Field label={m.code} htmlFor="claude-code-command" hint={m.codeHint}>
          <CopyField id="claude-code-command" value={claudeCodeCommand(token)} copyLabel={m.copyCode} copied={m.codeCopied} />
        </Field>
        {online && (
          <Field label={m.web} htmlFor="claude-web-address" hint={m.webHint}>
            <CopyField id="claude-web-address" value={mcpAddress()} copyLabel={t.made.copyAddress} copied={t.made.addressCopied} />
          </Field>
        )}
      </DialogContent>
    </Dialog>
  );
}
