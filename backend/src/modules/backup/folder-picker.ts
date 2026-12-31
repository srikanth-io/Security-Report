import { spawn } from 'node:child_process';

// Native "choose a folder" dialog for the backup destination. The API runs on
// the tester's own Windows machine (127.0.0.1), so the dialog opens on their
// desktop and returns a real path, which a browser folder picker cannot give.
// The starting folder travels in an environment variable, never in the
// script text, so a path cannot inject PowerShell.

export const folderPickerSupported = process.platform === 'win32';

const PICK = `
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.WindowState = 'Minimized'
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = 'Choose where to save the backup'
$dlg.ShowNewFolderButton = $true
if ($env:SECURITY_REPORT_PICK_START -and (Test-Path -LiteralPath $env:SECURITY_REPORT_PICK_START)) { $dlg.SelectedPath = $env:SECURITY_REPORT_PICK_START }
$res = $dlg.ShowDialog($owner)
if ($res -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($dlg.SelectedPath) }`;

const TIMEOUT_MS = 5 * 60 * 1000;

/** Opens the dialog; resolves the chosen folder, or null when cancelled. */
export function pickFolder(start?: string): Promise<string | null> {
  if (!folderPickerSupported) return Promise.reject(new Error('BACKUP_PICKER_UNSUPPORTED'));
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', PICK], {
      windowsHide: true,
      shell: false,
      env: { ...process.env, SECURITY_REPORT_PICK_START: start ?? '' },
    });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
    child.on('error', () => {
      clearTimeout(timer);
      reject(new Error('BACKUP_PICKER_FAILED'));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error('BACKUP_PICKER_FAILED'));
      const picked = out.trim();
      resolve(picked || null);
    });
  });
}
