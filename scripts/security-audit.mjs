#!/usr/bin/env node
// Runs `pnpm audit --audit-level=high` and fails on any high/critical finding.
// Wired into `preinstall` so dependency rot catches up on every install.
// Does nothing when offline (exit 0 instead of a false negative) — the next
// online install will catch it.
import { execSync } from 'node:child_process';

try {
  execSync('pnpm audit --audit-level=high --prod', {
    stdio: 'inherit',
    encoding: 'utf8',
  });
  console.log('  pnpm audit clean (level high)');
  process.exit(0);
} catch (err) {
  const msg = (err?.stderr ?? err?.stdout ?? '').toString();
  if (/ENOTFOUND|ECONNREFUSED|ENETUNREACH|network/i.test(msg)) {
    console.warn('  audit skipped (no network)');
    process.exit(0);
  }
  process.exit(err?.status ?? 1);
}
