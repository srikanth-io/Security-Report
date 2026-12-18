#!/usr/bin/env node
// Pre-commit secret scanner — refuses to let known secret patterns into git.
// Runs on the staged content only (so already-committed history isn't rescanned
// on every commit), reads `git diff --cached` line-by-line, and exits non-zero
// if any pattern matches. CLAUDE.md §14: "Secret scanner runs as pre-commit
// hook."
//
// Patterns cover the ones most likely to escape through this codebase:
// authentication secrets, cloud keys, private PEMs, CVSS report drafts
// containing live payloads that look like tokens. Tune by adding to PATTERNS.

import { execSync } from 'node:child_process';

const PATTERNS = [
  // Generic
  { name: 'generic-password',   re: /(?:password|passphrase|passwd|pwd)\s*[:=]\s*['"][^'"\s]{6,}['"]/i },
  { name: 'generic-token',      re: /(?:api[_-]?key|access[_-]?token|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}['"]/i },
  { name: 'bearer-header',      re: /Authorization\s*[:=]\s*['"]?Bearer\s+[A-Za-z0-9._\-]{20,}/i },
  // Cloud
  { name: 'aws-access-key',     re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'aws-secret-key',     re: /(?:aws[_-]?secret|aws[_-]?secret[_-]?access[_-]?key)\s*[:=]\s*['"][A-Za-z0-9/+=]{40}['"]/i },
  { name: 'google-api-key',     re: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  { name: 'slack-token',        re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'stripe-live-key',    re: /\bsk_live_[0-9a-zA-Z]{20,}\b/ },
  { name: 'github-token',       re: /\bghp_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{70,}\b/ },
  { name: 'jwt',                re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  // Crypto material
  { name: 'pem-private-key',    re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  // DB
  { name: 'database-url-pass',  re: /\b(?:postgres|postgresql|mysql|mongodb)(?:\+srv)?:\/\/[^:\/\s]+:[^@\s]{4,}@/ },
];

// Files we never want to rescan (and never want to commit).
const EXCLUDE = [
  /^data\//,
  /\.env(\.[a-z]+)?$/i,
  /\.db$|\.db-wal$|\.db-shm$/,
  /\.tar\.gz\.enc$/,
  // The scanner itself holds the patterns — it would match itself.
  /^scripts\/precommit-secrets\.mjs$/,
  // UI translation files — labels like `password: 'Password'` are not secrets
  // and this folder is contract-bound to hold user-facing text only (§15).
  /^packages\/content\/src\/ui\//,
];

function stagedFiles() {
  const out = execSync('git diff --cached --name-only --diff-filter=ACM', { encoding: 'utf8' });
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

function stagedContent(file) {
  try {
    return execSync(`git show ":${file}"`, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  } catch {
    return '';
  }
}

const hits = [];
for (const file of stagedFiles()) {
  if (EXCLUDE.some((r) => r.test(file))) continue;
  const content = stagedContent(file);
  content.split('\n').forEach((line, i) => {
    for (const { name, re } of PATTERNS) {
      if (re.test(line)) hits.push({ file, line: i + 1, name, preview: line.trim().slice(0, 120) });
    }
  });
}

if (hits.length) {
  console.error('\n  REFUSED TO COMMIT — possible secrets detected\n');
  for (const h of hits) {
    console.error(`  ${h.file}:${h.line}  ${h.name}`);
    console.error(`    ${h.preview}`);
  }
  console.error('\n  If this is a false positive, add the pattern to scripts/precommit-secrets.mjs');
  console.error('  EXCLUDE list, or rewrite the line so the secret does not appear literally.\n');
  process.exit(1);
}
process.exit(0);
