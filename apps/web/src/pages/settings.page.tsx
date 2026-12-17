import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Download,
  History,
  KeyRound,
  Lock,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserCircle,
} from 'lucide-react';
import { startRegistration } from '@simplewebauthn/browser';
import QRCode from 'qrcode';
import { api, ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Textarea } from '../components/ui/textarea';
import { InlineList, type FieldSpec } from '../components/inline-list';
import { useToast } from '../providers/toast.provider';
import { useSession } from '../providers/session.provider';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';

/**
 * Settings page. Six sub-panels in one Tabs strip, each mapped to a
 * concrete slice of the backend's §9 surface. The page is big by
 * design — this is where the single user tunes the app — but every
 * panel is self-contained so the file stays readable top to bottom.
 */
export function SettingsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-display font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Account, reference data, security and operational tools for this installation.
        </p>
      </div>

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="glossary">Glossary</TabsTrigger>
          <TabsTrigger value="references">References</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="backup">Backup</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfilePanel />
        </TabsContent>
        <TabsContent value="glossary">
          <GlossaryPanel />
        </TabsContent>
        <TabsContent value="references">
          <ReferencesPanel />
        </TabsContent>
        <TabsContent value="security">
          <SecurityPanel />
        </TabsContent>
        <TabsContent value="backup">
          <BackupPanel />
        </TabsContent>
        <TabsContent value="audit">
          <AuditPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// -------------------------------------------------------------- Profile

type Profile = {
  id: string;
  username: string;
  fullName?: string | null;
  displayName?: string | null;
  email?: string | null;
  jobTitle?: string | null;
  organisation?: string | null;
  phone?: string | null;
  timeZone?: string | null;
  reportSignature?: string | null;
  hasAvatar: boolean;
};

function ProfilePanel() {
  const qc = useQueryClient();
  const sess = useSession();
  const { push } = useToast();
  const [draft, setDraft] = useState<Partial<Profile>>({});
  const [avatarCacheBuster, setAvatarCacheBuster] = useState(0);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const q = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get<Profile>('/profile'),
  });

  useEffect(() => {
    if (q.data) {
      // Only hydrate editable fields; strip server-set ones.
      const { id, username, hasAvatar, ...editable } = q.data;
      void id; void username; void hasAvatar;
      setDraft(editable);
    }
  }, [q.data]);

  const save = useMutation({
    mutationFn: () =>
      api.patch<Profile>('/profile', {
        fullName: draft.fullName,
        displayName: draft.displayName,
        email: draft.email,
        jobTitle: draft.jobTitle,
        organisation: draft.organisation,
        phone: draft.phone,
        timeZone: draft.timeZone,
        reportSignature: draft.reportSignature,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      void sess.refresh();
      push({ title: 'Profile saved' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Save failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const uploadAvatar = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.upload<{ hasAvatar: boolean }>('/profile/avatar', fd);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      setAvatarCacheBuster((n) => n + 1);
      push({ title: 'Avatar uploaded' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Upload failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const removeAvatar = useMutation({
    mutationFn: () => api.del('/profile/avatar'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      setAvatarCacheBuster((n) => n + 1);
      push({ title: 'Avatar removed' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Remove failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground p-8">Loading…</p>;

  function set<K extends keyof Profile>(key: K, v: Profile[K]) {
    setDraft((prev) => ({ ...prev, [key]: v }));
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <UserCircle className="h-5 w-5" /> Avatar
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="aspect-square rounded-lg bg-muted overflow-hidden flex items-center justify-center">
            {q.data?.hasAvatar ? (
              <img
                src={`/api/profile/avatar?v=${avatarCacheBuster}`}
                alt="Avatar"
                className="w-full h-full object-cover"
              />
            ) : (
              <UserCircle className="h-24 w-24 text-muted-foreground/50" />
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadAvatar.mutate(f);
              e.target.value = '';
            }}
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="flex-1" onClick={() => fileRef.current?.click()}>
              <Camera className="h-4 w-4 mr-2" /> Upload
            </Button>
            {q.data?.hasAvatar && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (confirm('Remove avatar?')) removeAvatar.mutate();
                }}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPEG or WEBP, up to 2 MiB.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Details</CardTitle>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            <Save className="h-4 w-4 mr-2" /> {save.isPending ? 'Saving…' : 'Save profile'}
          </Button>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label>Username</Label>
            <Input value={q.data?.username ?? ''} disabled />
          </div>
          <div className="space-y-1">
            <Label>Full name</Label>
            <Input value={draft.fullName ?? ''} onChange={(e) => set('fullName', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Display name</Label>
            <Input value={draft.displayName ?? ''} onChange={(e) => set('displayName', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Email</Label>
            <Input value={draft.email ?? ''} onChange={(e) => set('email', e.target.value)} type="email" />
          </div>
          <div className="space-y-1">
            <Label>Job title</Label>
            <Input value={draft.jobTitle ?? ''} onChange={(e) => set('jobTitle', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Organisation</Label>
            <Input value={draft.organisation ?? ''} onChange={(e) => set('organisation', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Phone</Label>
            <Input value={draft.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Time zone</Label>
            <Input
              value={draft.timeZone ?? ''}
              onChange={(e) => set('timeZone', e.target.value)}
              placeholder="Africa/Nairobi"
            />
          </div>
          <div className="space-y-1 md:col-span-2">
            <Label>Report signature (appears under Prepared by)</Label>
            <Textarea
              rows={3}
              value={draft.reportSignature ?? ''}
              onChange={(e) => set('reportSignature', e.target.value)}
              placeholder="Srikanth Iyer / CREST Registered Penetration Tester / Lead, Offensive Security"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// -------------------------------------------------------------- Glossary

type GlossaryTerm = { id: string; term: string; definition: string };

function GlossaryPanel() {
  const fields: FieldSpec<GlossaryTerm>[] = [
    {
      key: 'term',
      label: 'Term',
      width: 'w-56',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="CVSS" />
      ),
    },
    {
      key: 'definition',
      label: 'Definition',
      renderEditor: (v, onChange) => (
        <Textarea rows={2} value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      ),
    },
  ];

  return (
    <InlineList<GlossaryTerm>
      title="Glossary"
      description="Terms the report defines in Appendix A; also surfaced in-app on hover where helpful."
      endpoint="glossary"
      listQueryKey={['glossary']}
      fields={fields}
      empty="No terms yet."
      rowSummary={(r) => r.term}
    />
  );
}

// ------------------------------------------------------------ References

type Reference = { id: string; label: string; url: string };

function ReferencesPanel() {
  const fields: FieldSpec<Reference>[] = [
    {
      key: 'label',
      label: 'Label',
      width: 'w-64',
      renderEditor: (v, onChange) => (
        <Input value={(v as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="OWASP ASVS 5.0" />
      ),
    },
    {
      key: 'url',
      label: 'URL',
      renderCell: (r) => (
        <a className="text-primary hover:underline font-mono text-xs" href={r.url} target="_blank" rel="noreferrer">
          {r.url}
        </a>
      ),
      renderEditor: (v, onChange) => (
        <Input
          value={(v as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://owasp.org/ASVS/"
          className="font-mono text-xs"
        />
      ),
    },
  ];

  return (
    <InlineList<Reference>
      title="References"
      description="Standards, playbooks and cheat sheets cited in the report's Appendix A."
      endpoint="references"
      listQueryKey={['references']}
      fields={fields}
      empty="No references yet."
      rowSummary={(r) => r.label}
    />
  );
}

// ------------------------------------------------------------- Security

type Passkey = { id: string; name: string; createdAt: string; lastUsedAt: string | null };

function SecurityPanel() {
  const qc = useQueryClient();
  const { push } = useToast();
  const { state, refresh } = useSession();
  const me = state.status === 'authed' ? state.me : undefined;

  const [setupOpen, setSetupOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [codesOpen, setCodesOpen] = useState(false);

  const passkeysQ = useQuery({
    queryKey: ['passkeys'],
    queryFn: () => api.get<Passkey[]>('/auth/passkeys'),
  });

  const register = useMutation({
    mutationFn: async (name: string) => {
      // Backend returns a 3-field envelope; startRegistration wants
      // only the WebAuthn options object. The challengeId must ride
      // back with the finish call so the server can look up the
      // pending challenge it stored.
      const envelope = await api.post<{ challengeId: string; options: any; passkeyName: string }>(
        '/auth/passkeys/register-start',
        { name },
      );
      const credential = await startRegistration(envelope.options);
      return api.post('/auth/passkeys/register-finish', {
        challengeId: envelope.challengeId,
        name,
        response: credential,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['passkeys'] });
      push({ title: 'Passkey added' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'WEBAUTHN_ERROR';
      push({ title: 'Register failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const removePasskey = useMutation({
    mutationFn: (id: string) => api.del(`/auth/passkeys/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['passkeys'] });
      push({ title: 'Passkey removed' });
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Remove failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const totpEnabled = !!me?.totpEnabled;

  return (
    <div className="space-y-6">
      {/* Two-factor */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" /> Two-factor (TOTP)
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Authenticator app code at sign-in. {totpEnabled ? 'Enabled.' : 'Not enabled yet.'}
            </p>
          </div>
          {totpEnabled ? (
            <Button variant="outline" onClick={() => setDisableOpen(true)}>
              Disable 2FA
            </Button>
          ) : (
            <Button onClick={() => setSetupOpen(true)}>Set up 2FA</Button>
          )}
        </CardHeader>
      </Card>

      {/* Recovery codes */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <KeyRound className="h-5 w-5" /> Recovery codes
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Ten single-use backup codes in case the authenticator is lost.
            </p>
          </div>
          <Button variant="outline" onClick={() => setCodesOpen(true)}>
            Generate new codes
          </Button>
        </CardHeader>
      </Card>

      {/* Passkeys */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Lock className="h-5 w-5" /> Passkeys
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Fingerprint / face / security key sign-in. Works on this host over localhost.
            </p>
          </div>
          <Button
            onClick={() => {
              const name = prompt('Name this passkey (e.g. "MacBook fingerprint")');
              if (name) register.mutate(name);
            }}
          >
            Add passkey
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {passkeysQ.isLoading && <p className="text-sm text-muted-foreground p-4">Loading…</p>}
          {!passkeysQ.isLoading && (passkeysQ.data?.length ?? 0) === 0 && (
            <p className="text-sm text-muted-foreground p-6 text-center">
              No passkeys registered.
            </p>
          )}
          {(passkeysQ.data ?? []).length > 0 && (
            <ul className="divide-y">
              {(passkeysQ.data ?? []).map((pk) => (
                <li key={pk.id} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{pk.name}</div>
                    <div className="text-xs text-muted-foreground font-mono">
                      Added {new Date(pk.createdAt).toISOString().slice(0, 10)}
                      {pk.lastUsedAt && ` · last used ${new Date(pk.lastUsedAt).toISOString().slice(0, 10)}`}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (confirm(`Remove passkey "${pk.name}"?`)) removePasskey.mutate(pk.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <TotpSetupDialog open={setupOpen} onClose={() => setSetupOpen(false)} onEnabled={() => refresh()} />
      <TotpDisableDialog open={disableOpen} onClose={() => setDisableOpen(false)} onDisabled={() => refresh()} />
      <RecoveryCodesDialog open={codesOpen} onClose={() => setCodesOpen(false)} />
    </div>
  );
}

function TotpSetupDialog({
  open,
  onClose,
  onEnabled,
}: {
  open: boolean;
  onClose: () => void;
  onEnabled: () => void;
}) {
  const { push } = useToast();
  const [data, setData] = useState<{ otpauthUri: string; secret: string } | null>(null);
  const [qr, setQr] = useState<string>('');
  const [code, setCode] = useState('');
  // Backend issues a fresh set of recovery codes when 2FA is first
  // enabled; show them once (this is the only chance) before letting
  // the operator close the dialog.
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open) {
      setData(null);
      setCode('');
      setQr('');
      setRecoveryCodes(null);
      return;
    }
    api
      .post<{ otpauthUri: string; secret: string }>('/auth/2fa/setup', {})
      .then(async (r) => {
        setData(r);
        const dataUrl = await QRCode.toDataURL(r.otpauthUri, { width: 240 });
        setQr(dataUrl);
      })
      .catch((e) => {
        const c = e instanceof ApiError ? e.code : 'HTTP_0';
        push({ title: 'Setup failed', description: codeToText(c), variant: 'destructive' });
        onClose();
      });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const verify = useMutation({
    // Backend wants {secret, code}; the secret ties the verification
    // to the setup call so an attacker who racks up 6-digit guesses
    // on a hijacked session can't bind their own authenticator.
    mutationFn: () =>
      api.post<{ ok: true; recoveryCodes: string[] }>('/auth/2fa/verify', {
        secret: data?.secret,
        code,
      }),
    onSuccess: (resp) => {
      push({ title: '2FA enabled' });
      onEnabled();
      setRecoveryCodes(resp.recoveryCodes ?? []);
    },
    onError: (e) => {
      const c = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Verify failed', description: codeToText(c), variant: 'destructive' });
    },
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        {recoveryCodes ? (
          <>
            <DialogHeader>
              <DialogTitle>Save your recovery codes</DialogTitle>
              <DialogDescription>
                Each code works once. Store them off this machine — they are the only way back
                in if the authenticator is lost, and this is the only time the full list is
                shown.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-2 p-2 bg-muted rounded">
              {recoveryCodes.map((c) => (
                <code key={c} className="font-mono text-sm px-2 py-1 bg-background rounded text-center">
                  {c}
                </code>
              ))}
            </div>
            <DialogFooter>
              <Button onClick={onClose}>I saved them</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Set up two-factor</DialogTitle>
              <DialogDescription>
                Scan with any authenticator app, then enter the 6-digit code to confirm.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col items-center gap-4">
              {qr && <img src={qr} alt="2FA QR code" className="rounded border" />}
              {data && (
                <div className="text-center">
                  <p className="text-xs text-muted-foreground mb-1">Or paste the secret manually:</p>
                  <code className="font-mono text-xs bg-muted px-2 py-1 rounded break-all">
                    {data.secret}
                  </code>
                </div>
              )}
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="font-mono text-center text-xl w-40 tracking-widest"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                onClick={() => verify.mutate()}
                disabled={code.length !== 6 || verify.isPending || !data?.secret}
              >
                Enable 2FA
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TotpDisableDialog({
  open,
  onClose,
  onDisabled,
}: {
  open: boolean;
  onClose: () => void;
  onDisabled: () => void;
}) {
  const { push } = useToast();
  const [code, setCode] = useState('');

  const disable = useMutation({
    mutationFn: () => api.post('/auth/2fa/disable', { code }),
    onSuccess: () => {
      push({ title: '2FA disabled' });
      onDisabled();
      onClose();
      setCode('');
    },
    onError: (e) => {
      const c = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Disable failed', description: codeToText(c), variant: 'destructive' });
    },
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Disable two-factor</DialogTitle>
          <DialogDescription>
            Confirm with a current 6-digit code. Sign-in will only need the password after this.
          </DialogDescription>
        </DialogHeader>
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="123456"
          className="font-mono text-center text-xl w-40 tracking-widest mx-auto"
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => disable.mutate()} disabled={code.length !== 6 || disable.isPending}>
            Disable 2FA
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RecoveryCodesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { push } = useToast();
  const [codes, setCodes] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open) setCodes(null);
  }, [open]);

  const generate = useMutation({
    mutationFn: () => api.post<{ codes: string[] }>('/auth/recovery-codes', {}),
    onSuccess: (data) => {
      setCodes(data.codes);
      push({
        title: 'New codes generated',
        description: 'Save them — the full list will only appear here once.',
      });
    },
    onError: (e) => {
      const c = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Generate failed', description: codeToText(c), variant: 'destructive' });
    },
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Recovery codes</DialogTitle>
          <DialogDescription>
            Each code works once. Generating new codes invalidates any you had before.
          </DialogDescription>
        </DialogHeader>
        {codes ? (
          <div className="grid grid-cols-2 gap-2 p-2 bg-muted rounded">
            {codes.map((c) => (
              <code key={c} className="font-mono text-sm px-2 py-1 bg-background rounded text-center">
                {c}
              </code>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Click Generate to replace the current set.
          </p>
        )}
        <DialogFooter>
          {codes ? (
            <Button onClick={onClose}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={() => generate.mutate()} disabled={generate.isPending}>
                Generate
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// --------------------------------------------------------------- Backup

function BackupPanel() {
  const { push } = useToast();
  const [passphrase, setPassphrase] = useState('');
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ filename: string; bytes: number; sha256: string } | null>(null);

  const run = useMutation({
    mutationFn: () => api.post<{ filename: string; bytes: number; sha256: string }>('/backup', { passphrase }),
    onSuccess: (data) => {
      setResult(data);
      setOpen(false);
      setPassphrase('');
      push({ title: 'Backup written', description: `${(data.bytes / 1024 / 1024).toFixed(2)} MB` });
    },
    onError: (e) => {
      const c = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Backup failed', description: codeToText(c), variant: 'destructive' });
    },
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Download className="h-5 w-5" /> Encrypted backup
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Writes SQLite + evidence + issued PDFs to an AES-256-GCM archive under data/backups/.
            Passphrase must be at least 12 characters.
          </p>
        </CardHeader>
        <CardContent>
          <Button onClick={() => setOpen(true)}>Create backup now</Button>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Last backup</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              <span className="text-muted-foreground">Filename: </span>
              <code className="font-mono text-xs">{result.filename}</code>
            </div>
            <div>
              <span className="text-muted-foreground">Size: </span>
              {(result.bytes / 1024 / 1024).toFixed(2)} MB
            </div>
            <div className="font-mono text-xs break-all">
              <span className="text-muted-foreground font-sans">SHA-256: </span>
              {result.sha256}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Backup passphrase</DialogTitle>
            <DialogDescription>
              The archive is encrypted with this passphrase. We don't store it — losing it loses
              the backup.
            </DialogDescription>
          </DialogHeader>
          <Input
            type="password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="At least 12 characters"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => run.mutate()} disabled={passphrase.length < 12 || run.isPending}>
              {run.isPending ? 'Encrypting…' : 'Encrypt & save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -------------------------------------------------------------- Audit log

type AuditEntry = {
  id: string;
  at: string;
  action: string;
  method: string;
  path: string;
  statusCode: number;
  actorUsername: string | null;
  entity: string | null;
  entityId: string | null;
  diff: unknown;
};

function AuditPanel() {
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [prev, setPrev] = useState<(string | undefined)[]>([]);
  const q = useQuery({
    queryKey: ['audit', cursor ?? 'first'],
    queryFn: () =>
      api.get<{ items: AuditEntry[]; nextCursor: string | null }>(
        `/audit?limit=50${cursor ? `&cursor=${cursor}` : ''}`,
      ),
  });

  const rows = q.data?.items ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-lg flex items-center gap-2">
            <History className="h-5 w-5" /> Audit log
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            One row per write. Passwords and 2FA secrets are redacted.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={prev.length === 0}
            onClick={() => {
              const last = prev[prev.length - 1];
              setPrev(prev.slice(0, -1));
              setCursor(last);
            }}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!q.data?.nextCursor}
            onClick={() => {
              setPrev([...prev, cursor]);
              setCursor(q.data?.nextCursor ?? undefined);
            }}
          >
            Next
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y bg-muted/40 text-left">
              <th className="py-2 px-3 w-44 font-medium">When</th>
              <th className="py-2 px-3 w-32 font-medium">Actor</th>
              <th className="py-2 px-3 w-16 font-medium">Method</th>
              <th className="py-2 px-3 font-medium">Path</th>
              <th className="py-2 px-3 w-16 font-medium">Status</th>
              <th className="py-2 px-3 w-28 font-medium">Entity</th>
            </tr>
          </thead>
          <tbody>
            {q.isLoading && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-sm text-muted-foreground">
                  Loading…
                </td>
              </tr>
            )}
            {!q.isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-sm text-muted-foreground">
                  No audit rows yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b hover:bg-muted/20">
                <td className="py-2 px-3 text-xs font-mono">
                  {new Date(r.at).toISOString().replace('T', ' ').slice(0, 19)}
                </td>
                <td className="py-2 px-3 text-xs">{r.actorUsername ?? <span className="text-muted-foreground">—</span>}</td>
                <td className="py-2 px-3 text-xs font-mono">{r.method}</td>
                <td className="py-2 px-3 text-xs font-mono">
                  <span className={auditStatusClass(r.statusCode)}>{r.path}</span>
                </td>
                <td className="py-2 px-3 text-xs font-mono">{r.statusCode}</td>
                <td className="py-2 px-3 text-xs">
                  {r.entity ?? <span className="text-muted-foreground">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

function auditStatusClass(status: number): string {
  if (status >= 500) return 'text-destructive';
  if (status >= 400) return 'text-sev-medium';
  return '';
}

// Suppress unused imports until the panel uses them.
void Upload;
void useMemo;
