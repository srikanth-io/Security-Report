import { test, expect } from './fixtures';
import { serve } from './mock-api';

// Connecting an AI app again: the older tokens made for it are listed beside the
// new one, and can be revoked there. API mocked: playwright test 19-connect-app --no-deps
test('older tokens for the same app can be revoked while connecting it', async ({ page }) => {
  const token = (id: string, name: string) => ({ id, name, scope: 'write', createdAt: '2026-11-02T09:00:00Z', expiresAt: '2027-02-02T09:00:00Z', lastUsedAt: id === 'old' ? '2026-12-30T09:00:00Z' : null });
  let tokens = [token('old', 'Claude'), token('code', 'Claude Code')];
  const revoked: string[] = [];
  let made = 0;
  const ok = (rObj: unknown) => ({ json: { rCode: 200, rObj, rMsg: [] } });
  await serve(page, 'authed');
  await page.route(/listApiTokens/, (r) => r.fulfill(ok(tokens)));
  await page.route(/createApiToken/, (r) => {
    const id = `new-${++made}`;
    tokens = [token(id, r.request().postDataJSON().name), ...tokens];
    return r.fulfill(ok({ id, token: 'srm_example', expiresAt: '2027-03-31T09:00:00Z' }));
  });
  await page.route(/revokeApiToken/, (r) => {
    const id = r.request().url().split('/').pop()!;
    revoked.push(id);
    tokens = tokens.filter((k) => k.id !== id);
    return r.fulfill(ok(null));
  });

  await page.goto('/settings/apiTokens');
  await page.getByRole('button', { name: 'Connect Claude', exact: true }).click();
  await page.locator('#api-token-password').fill('example-password');
  await page.getByRole('button', { name: 'Continue' }).click();

  const dialog = page.getByRole('dialog', { name: 'Add it to Claude' });
  await expect(dialog.getByText('Older tokens for Claude')).toBeVisible();
  // Only this app's older token: not the new one, nor Claude Code's.
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  if (process.env.SHOTS) await page.waitForTimeout(800).then(() => page.screenshot({ path: `${process.env.SHOTS}/connect.png` }));
  await dialog.getByRole('button', { name: /^Revoke Claude, created/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(dialog.getByText('Older tokens for Claude')).toHaveCount(0);
  expect(revoked).toEqual(['old']);
  await expect(dialog.locator('#connect-token')).toHaveValue('srm_example');

  // Claude Code: the command takes the saved entry out before adding the new one.
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('radio', { name: 'Claude Code' }).click();
  await page.getByRole('button', { name: 'Connect Claude Code' }).click();
  await page.locator('#api-token-password').fill('example-password');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#connect-paste')).toHaveValue(/^claude mcp remove --scope user Security-Reports-MCP; claude mcp add /);
});
