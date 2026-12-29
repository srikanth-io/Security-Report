import { test as base, expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The throwaway e2e account. Its password is never in the repo: it comes from
 * E2E_PASSWORD, or from e2e/.auth/password.txt (git-ignored), which is
 * generated on the first run, when the suite signs the account up.
 */
function e2ePassword(): string {
  if (process.env.E2E_PASSWORD) return process.env.E2E_PASSWORD;
  const file = fileURLToPath(new URL('.auth/password.txt', import.meta.url));
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const fresh = `E2e-${randomBytes(12).toString('base64url')}#9a`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, fresh);
  return fresh;
}

export const USER = {
  username: 'endtoend-tester',
  password: e2ePassword(),
  email: 'e2e@example.test',
};

/** A short unique suffix so reruns never collide on names or codes. */
export const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);

/**
 * Every test fails on an uncaught page error or a console error, except for the
 * 401 the app expects while it checks the session.
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const t = m.text();
        if (/status of 401|status of 404 \(Not Found\)$/.test(t) && /Failed to load resource/.test(t)) return;
        // The report preview iframe is sandboxed without allow-scripts; Chrome
        // logs that block. It is the protection working, not an app error.
        if (/Blocked script execution .* sandboxed/.test(t)) return;
        errors.push(`console: ${t}`);
      });
      await use(errors);
      expect(errors, 'no uncaught errors in the browser').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Wait for the global loader and any route skeletons to settle. */
export async function settle(page: Page) {
  // The address changes first; the old page stays until the new one can be drawn.
  await page.waitForFunction(() => {
    const shown = document.querySelector('[data-page]')?.getAttribute('data-page');
    return (!shown || shown === location.pathname) && !document.documentElement.classList.contains('m-page-switching');
  });
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0, { timeout: 15_000 });
}

/** An engagement with a draft initial round and findings with the given titles, made through the API. */
export async function seedEngagement(request: APIRequestContext, name: string, titles: string[]) {
  const data = async (r: APIResponse) => {
    expect(r.ok(), `${r.url()} ${r.status()}`).toBe(true);
    return (await r.json()).rObj;
  };
  const client = await data(await request.post('/api/clients/createClient', { data: { name, shortCode: `S${uid().slice(0, 6).toUpperCase()}` } }));
  const engagement = await data(
    await request.post('/api/engagements/createEngagement', {
      data: {
        clientId: client.id,
        title: name,
        targetName: 'Portal',
        platformOperator: 'Ops',
        windowStart: '2026-01-05',
        windowEnd: '2026-01-09',
        preparedBy: 'E2E',
        environment: 'UAT',
        approach: 'Grey box',
      },
    }),
  );
  const round = await data(await request.post(`/api/engagements/${engagement.id}/createRound`, { data: { kind: 'initial' } }));
  const findings: { id: string; code: string }[] = [];
  for (const title of titles) findings.push(await data(await request.post(`/api/engagements/${engagement.id}/createFinding`, { data: { title } })));
  return { clientId: client.id as string, engagementId: engagement.id as string, roundId: round.id as string, findings };
}
