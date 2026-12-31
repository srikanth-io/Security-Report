import type { APIResponse } from '@playwright/test';
import shared from '@security-report/shared';
import { test, expect, settle, uid } from './fixtures';

// Safeguards that once failed silently: each test here covers a fixed bug.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
// The package is CommonJS, so Node gives its exports as one default object.
const { OWASP_TOP_10_2025 } = shared as unknown as typeof import('@security-report/shared');
const data = async (r: APIResponse) => (await r.json()).rObj;
const failure = (rCode: number, code: string) => ({ status: rCode, json: { rCode, rObj: {}, rMsg: [code], req_id: 'e2e' } });

test.describe.serial('Data rules', () => {
  const id = uid();
  let engagementId = '';
  let roundId = '';
  let snapshotId = '';

  test('findings created at the same moment each get their own code', async ({ request }) => {
    const client = await data(
      await request.post('/api/clients/createClient', { data: { name: `Safeguard ${id}`, shortCode: `SG${id.slice(0, 5).toUpperCase()}` } }),
    );
    const engagement = await data(
      await request.post('/api/engagements/createEngagement', {
        data: {
          clientId: client.id,
          title: `Safeguard ${id}`,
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
    engagementId = engagement.id;
    expect(engagementId).toBeTruthy();
    const round = await data(await request.post(`/api/engagements/${engagementId}/createRound`, { data: { kind: 'initial' } }));
    roundId = round.id;

    const made = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        request.post(`/api/engagements/${engagementId}/createFinding`, {
          data: { title: `Finding ${i}`, owaspTop10: OWASP_TOP_10_2025[i] },
        }),
      ),
    );
    expect(made.map((r) => r.status())).toEqual(Array(8).fill(201));
    const list = await data(await request.get(`/api/engagements/${engagementId}/listFindings`));
    expect(new Set(list.map((f: { code: string }) => f.code)).size).toBe(8);
    const snapshots = await data(await request.get(`/api/rounds/${roundId}/listSnapshots`));
    snapshotId = snapshots[0].id;
  });

  test('every OWASP Top 10:2025 category can be saved', async ({ request }) => {
    for (const owaspTop10 of OWASP_TOP_10_2025) {
      const r = await request.post(`/api/engagements/${engagementId}/createFinding`, { data: { title: owaspTop10, owaspTop10 } });
      expect(r.status(), owaspTop10).toBe(201);
    }
  });

  test('a page renamed to .png is refused as evidence', async ({ request }) => {
    const send = (buffer: Buffer) =>
      request.post(`/api/snapshots/${snapshotId}/uploadEvidence`, {
        multipart: { file: { name: 'shot.png', mimeType: 'image/png', buffer }, caption: 'Shot', phase: 'before' },
      });
    expect((await send(Buffer.from('<html><script>1</script></html>'))).status()).toBe(400);
    expect((await send(PNG)).status()).toBe(201);
  });

  test('a draft round with findings can be deleted', async ({ request }) => {
    expect((await request.delete(`/api/rounds/deleteRound/${roundId}`)).status()).toBe(200);
    expect(await data(await request.get(`/api/engagements/${engagementId}/listFindings`))).toEqual([]);
  });
});

test('new recovery codes need the current password', async ({ request }) => {
  expect((await request.post('/api/auth/regenerateRecoveryCodes', { data: {} })).status()).toBe(400);
  expect((await request.post('/api/auth/regenerateRecoveryCodes', { data: { password: 'wrong' } })).status()).toBe(401);
});

test('a password reset without a code is refused, whether or not the account exists', async ({ request }) => {
  const reset = (identifier: string, extra = {}) =>
    request.post('/api/auth/resetPassword', { data: { identifier, password: `Reset-${uid()}-9!`, ...extra } });
  const known = await reset('endtoend-tester', { totp: '000000' });
  const unknown = await reset(`nobody-${uid()}`, { totp: '000000' });
  expect([known.status(), unknown.status()]).toEqual([401, 401]);
  expect((await known.json()).rMsg).toEqual((await unknown.json()).rMsg);
  expect((await reset('endtoend-tester')).status()).toBe(401);
});

test('an unknown address shows Page not found', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByText('Page not found')).toBeVisible();
});

test.describe('when the API fails', () => {
  test('the dashboard shows an error, not zeros', async ({ page, consoleErrors }) => {
    await page.route('**/api/dashboard/getPortfolio', (r) => r.fulfill(failure(500, 'INTERNAL_ERROR')));
    await page.goto('/');
    await expect(page.getByText('Could not load this').first()).toBeVisible();
    consoleErrors.length = 0; // the browser logs each 500 made above
  });

  test('a signed-in user is not sent to sign-in when the API is down', async ({ page, consoleErrors }) => {
    await page.route('**/api/auth/getCurrentUser', (r) => r.fulfill({ status: 502, body: '' }));
    await page.goto('/');
    await expect(page.getByText('The API is not answering.', { exact: false })).toBeVisible();
    await expect(page).not.toHaveURL(/login/);
    await page.unroute('**/api/auth/getCurrentUser');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    consoleErrors.length = 0;
  });

  test('an ended session goes to sign-in', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await page.route('**/api/clients/listClients', (r) => r.fulfill(failure(401, 'AUTH_SESSION_EXPIRED')));
    await page.getByRole('link', { name: 'Clients' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
