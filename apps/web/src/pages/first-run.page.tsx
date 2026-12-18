import { useState } from 'react';
import { useSession } from '../providers/session.provider';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { ApiError } from '../lib/api';
import { codeToText } from '../lib/utils';

export function FirstRunPage() {
  const { firstRun } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await firstRun({ username, password, fullName: fullName || undefined, email: email || undefined });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      setErr(codeToText(code, 'Setup failed. Check your details and try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/20 px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="font-display">Set up your account</CardTitle>
          <CardDescription>
            First-run: pick a username and strong password. The database is local to this machine.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="su-username">Username</Label>
              <Input id="su-username" autoComplete="username" required minLength={3}
                value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="su-password">Password</Label>
              <Input id="su-password" type="password" autoComplete="new-password" required minLength={10}
                value={password} onChange={(e) => setPassword(e.target.value)} />
              <p className="text-xs text-muted-foreground">At least 10 characters.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="su-fullName">Full name</Label>
              <Input id="su-fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="su-email">Email</Label>
              <Input id="su-email" type="email" autoComplete="email"
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? 'Creating account…' : 'Create account'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
