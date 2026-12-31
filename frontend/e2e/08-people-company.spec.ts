import type { Browser, Page } from '@playwright/test';
import { test, expect, settle, uid, USER } from './fixtures';

// People and company profiles: a member shares the data but not the owner
// screens; a client carries its company profile and logo. (Inviting other
// companies was removed on 2026-12-28: the app serves one organisation.)
const id = uid();

/** Opens an invitation link in a clean browser and signs the person up. */
async function join(browser: Browser, link: string, username: string): Promise<Page> {
  const page = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await page.goto(link);
  await page.fill('#su-username', username);
  await page.fill('#su-email', `${username}@example.test`);
  await page.fill('#su-password', USER.password);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  return page;
}

// A 1×1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe.serial('People and company profiles', () => {
  test.slow(); // signs up a person in a second browser

  test('there is no Companies screen any more', async ({ page }) => {
    await page.goto('/settings');
    await settle(page);
    await expect(page.getByRole('tab', { name: 'People' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Companies' })).toHaveCount(0);
  });

  test('the report issuer is SwiftAnt or no company, and its logo can be deleted and restored', async ({ page }) => {
    await page.goto('/settings/people');
    await settle(page);
    const swiftant = page.getByRole('radio', { name: /SwiftAnt/ });
    const none = page.getByRole('radio', { name: /No company/ });
    await expect(swiftant).toBeChecked();

    await none.click();
    await expect(none).toBeChecked();
    const org = async () => (await (await page.request.get('/api/organization/getOrganization')).json()).rObj;
    await expect.poll(async () => (await org()).reportIssuer).toBe('none');

    await swiftant.click();
    await expect.poll(async () => (await org()).reportIssuer).toBe('swiftant');

    // Delete the logo: reports print the name instead; then restore the built-in one.
    await page.getByRole('button', { name: 'Edit logo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete logo' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete logo' }).click();
    await expect.poll(async () => (await org()).logo).toBe('none');
    await expect(page.getByText('No logo: reports print the company name.')).toBeVisible();
    await page.getByRole('button', { name: 'Edit logo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Use the built-in logo' }).click();
    await expect.poll(async () => (await org()).logo).toBe('builtin');
  });

  test('a client keeps its company profile and logo', async ({ page }) => {
    const name = `Profile client ${id}`;
    await page.goto('/clients');
    await page.getByRole('button', { name: 'Add client' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Client name').fill(name);
    await dialog.getByLabel('Short code').fill(`P${id.slice(0, 5).toUpperCase()}`);
    await dialog.getByLabel('Legal name').fill(`${name} Ltd`);
    await dialog.getByLabel('Website').fill('not a url');
    await dialog.getByLabel('Accent colour', { exact: true }).fill('#0a2540');
    await dialog.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await dialog.getByRole('button', { name: 'Save client' }).click();
    await expect(dialog.getByText('Start the address with http:// or https://.')).toBeVisible();
    await dialog.getByLabel('Website').fill('https://example.com');
    await dialog.getByRole('button', { name: 'Save client' }).click();
    await expect(dialog).toHaveCount(0);

    const clients = (await (await page.request.get('/api/clients/listClients')).json()).rObj;
    const saved = clients.find((c: { name: string }) => c.name === name);
    expect(saved).toMatchObject({ legalName: `${name} Ltd`, website: 'https://example.com', brandColor: '#0a2540', hasLogo: true });
    expect((await page.request.get(`/api/clients/getClientLogo/${saved.id}`)).status()).toBe(200);

    await page.goto(`/clients/${saved.id}`);
    await expect(page.getByRole('heading', { name: 'Company profile' })).toBeVisible();
    await expect(page.getByText(`${name} Ltd`)).toBeVisible();
  });

  test('a member shares the data but not the owner screens, and can be removed', async ({ page, browser }) => {
    await page.request.post('/api/clients/createClient', { data: { name: `Shared client ${id}`, shortCode: `S${id.slice(0, 5).toUpperCase()}` } });
    await page.goto('/settings/people');
    await page.getByRole('button', { name: 'Invite member' }).click();
    const link = await page.getByRole('textbox', { name: 'Invitation link' }).inputValue();
    await page.keyboard.press('Escape');
    const member = await join(browser, link, `member-${id}`);

    const shared = (await (await member.request.get('/api/clients/listClients')).json()).rObj;
    expect(shared.some((c: { name: string }) => c.name === `Shared client ${id}`)).toBe(true);
    await member.goto('/settings/people');
    await expect(member).toHaveURL(/\/settings$/);
    await expect(member.getByRole('tab', { name: 'People' })).toHaveCount(0);

    await page.reload();
    await page.getByRole('row').filter({ hasText: `member-${id}@example.test` }).getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Remove' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByText(`member-${id}@example.test`)).toHaveCount(0);
    expect((await member.request.get('/api/clients/listClients')).status()).toBe(401);
  });
});

test('a person creates an account, waits for approval, and signs in once an owner approves', async ({ page, browser }) => {
  test.slow();
  const username = `asker-${id.replace(/[^a-z]/g, '') || 'x'}`;
  const visitor = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  const signIn = async () => {
    await visitor.goto('/login');
    await visitor.fill('#username', username);
    await visitor.fill('#password', USER.password);
    await visitor.getByRole('button', { name: /^log in$/i }).click();
  };

  await visitor.goto('/login');
  await visitor.getByRole('link', { name: 'Create account' }).click();
  await visitor.fill('#su-username', username);
  await visitor.fill('#su-email', `${username}@example.test`);
  await visitor.fill('#su-password', USER.password);
  await visitor.getByRole('checkbox').check();
  await visitor.getByRole('button', { name: 'Create Account' }).click();
  await expect(visitor.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
  await signIn();
  await expect(visitor.getByText('Your account is waiting for approval.')).toBeVisible();

  await page.goto('/settings/people');
  const row = page.getByRole('row').filter({ hasText: `${username}@example.test` });
  await expect(row.getByText('Waiting for approval')).toBeVisible();
  await row.getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Approve as member' }).click();
  await expect(row.getByText('Member', { exact: true })).toBeVisible();

  await signIn();
  await expect(visitor.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

  await row.getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(row).toHaveCount(0);
});
