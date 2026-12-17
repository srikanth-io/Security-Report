#!/usr/bin/env node
// Install project git hooks on `pnpm install`. Pure Node so Windows works.
// Writes .git/hooks/pre-commit which invokes the secret scanner.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

try {
  // Figure out the git dir (might be a worktree, submodule, etc.).
  const gitDir = execSync('git rev-parse --git-common-dir', { encoding: 'utf8' }).trim();
  const hookDir = join(gitDir, 'hooks');
  if (!existsSync(hookDir)) mkdirSync(hookDir, { recursive: true });
  const hookPath = join(hookDir, 'pre-commit');

  const body = `#!/bin/sh
# Installed by scripts/install-git-hooks.mjs. Runs on every commit.
node "$(git rev-parse --show-toplevel)/scripts/precommit-secrets.mjs" || exit 1
`;

  // Only write / overwrite our marker so we don't clobber a developer's
  // existing pre-commit if they built one.
  const marker = 'Installed by scripts/install-git-hooks.mjs';
  if (existsSync(hookPath)) {
    const current = readFileSync(hookPath, 'utf8');
    if (!current.includes(marker)) {
      console.warn('  pre-commit hook exists and is not ours — skipping install');
      process.exit(0);
    }
  }
  writeFileSync(hookPath, body, { mode: 0o755 });
  try { chmodSync(hookPath, 0o755); } catch {}
  console.log('  git pre-commit hook installed');
} catch (err) {
  // Not a git repo (e.g. docker build context) → skip silently
  if (/not a git repository/i.test(String(err))) process.exit(0);
  console.warn('  git hook install skipped:', err?.message ?? err);
  process.exit(0);
}
