import { spawn } from 'node:child_process';

// Windows DPAPI (CurrentUser scope) through PowerShell. The secret travels on
// stdin, never in arguments, so it does not show up in the process list.
// Only the same Windows user on the same machine can unprotect it.

export const dpapiSupported = process.platform === 'win32';

const PROTECT = `
Add-Type -AssemblyName System.Security
$in = [Console]::In.ReadToEnd()
$bytes = [Text.Encoding]::UTF8.GetBytes($in)
$out = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, 'CurrentUser')
[Console]::Out.Write([Convert]::ToBase64String($out))`;

const UNPROTECT = `
Add-Type -AssemblyName System.Security
$in = [Console]::In.ReadToEnd().Trim()
$bytes = [Convert]::FromBase64String($in)
$out = [Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, 'CurrentUser')
[Console]::Out.Write([Convert]::ToBase64String($out))`;

function run(script: string, input: string): Promise<string> {
  if (!dpapiSupported) return Promise.reject(new Error('BACKUP_AUTO_UNSUPPORTED'));
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true,
      shell: false,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('error', () => reject(new Error('BACKUP_SECRET_FAILED')));
    child.on('close', (code) => (code === 0 && out ? resolve(out.trim()) : reject(new Error(`BACKUP_SECRET_FAILED: ${err.slice(0, 200)}`))));
    child.stdin.end(input, 'utf8');
  });
}

export async function protect(secret: string): Promise<string> {
  return run(PROTECT, secret);
}

export async function unprotect(blob: string): Promise<string> {
  const b64 = await run(UNPROTECT, blob);
  return Buffer.from(b64, 'base64').toString('utf8');
}
