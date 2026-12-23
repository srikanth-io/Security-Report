import type { Browser, Page } from '@playwright/test';
import { test, expect, settle, uid, USER } from './fixtures';

// Companies and people: each invited company sees only its own data, and a
// member sees less than an owner.
const id = uid();
const COMPANY = `Beta ${id}`;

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

async function takeLink(page: Page) {
  const link = await page.getByRole('textbox', { name: 'Invitation link' }).inputValue();
  await page.keyboard.press('Escape');
  return link;
}

test.describe.serial('Companies', () => {
  test.slow(); // each test signs up a person in a second browser
  let beta: Page;
  let companyLink = '';

  test('the host invites a company, and its owner sees none of the host’s data', async ({ page, browser }) => {
    await page.request.post('/api/clients/createClient', { data: { name: `Host client ${id}`, shortCode: `H${id.slice(0, 6).toUpperCase()}` } });

    await page.goto('/settings/companies');
    await page.getByRole('textbox', { name: 'New company name' }).fill(COMPANY);
    await page.getByRole('button', { name: 'Create invitation' }).click();
    companyLink = await takeLink(page);
    await expect(page.getByRole('row', { name: new RegExp(COMPANY) })).toBeVisible();

    beta = await join(browser, companyLink, `beta-${id}`);
    await beta.goto('/clients');
    await settle(beta);
    await expect(beta.getByText(`Host client ${id}`)).toHaveCount(0);
    await beta.goto('/settings');
    await expect(beta.getByRole('tab', { name: 'People' })).toBeVisible();
    await expect(beta.getByRole('tab', { name: 'Backup' })).toHaveCount(0);
    await expect(beta.getByRole('tab', { name: 'Companies' })).toHaveCount(0);
  });

  test('a used link does not work again', async ({ browser }) => {
    const page = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
    await page.goto(companyLink);
    await expect(page.getByRole('heading', { name: 'This invitation does not work' })).toBeVisible();
  });

  test('a member shares the data but not the owner screens, and can be removed', async ({ browser }) => {
    await beta.request.post('/api/clients/createClient', { data: { name: `Beta client ${id}`, shortCode: 'BETA' } });
    await beta.goto('/settings/people');
    await beta.getByRole('button', { name: 'Invite member' }).click();
    const member = await join(browser, await takeLink(beta), `member-${id}`);

    await member.goto('/clients');
    await expect(member.getByText(`Beta client ${id}`).first()).toBeVisible();
    await member.goto('/settings/people');
    await expect(member).toHaveURL(/\/settings$/);
    await expect(member.getByRole('tab', { name: 'People' })).toHaveCount(0);
    await expect(member.getByRole('tab', { name: 'Audit log' })).toHaveCount(0);

    await beta.reload();
    await beta.getByRole('button', { name: `Actions for member-${id}` }).click();
    await beta.getByRole('menuitem', { name: 'Remove' }).click();
    await beta.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    await expect(beta.getByText(`member-${id}@example.test`)).toHaveCount(0);
    expect((await member.request.get('/api/clients/listClients')).status()).toBe(401);
  });
});
