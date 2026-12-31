import { test, expect, settle, uid } from './fixtures';

test.describe('Live updates', () => {
  const add = async (page: import('@playwright/test').Page, name: string) => {
    const shortCode = `L${uid().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}`;
    expect((await page.request.post('/api/clients/createClient', { data: { name, shortCode } })).status()).toBe(201);
  };

  test('another person’s change appears without a reload', async ({ page, context }) => {
    const stream = page.waitForResponse(/listenForChanges/);
    await page.goto('/clients');
    await settle(page);
    expect((await stream).status()).toBe(200);
    const name = `Live client ${uid()}`;
    await add(await context.newPage(), name);
    await expect(page.getByText(name).first()).toBeVisible();
  });

  test('an open form keeps what is typed, and the list catches up after it closes', async ({ page }) => {
    const stream = page.waitForResponse(/listenForChanges/);
    await page.goto('/clients');
    await settle(page);
    await stream;
    await page.getByRole('button', { name: 'Add client' }).first().click();
    const field = page.getByRole('dialog').getByLabel('Client name');
    await field.fill('Half typed');
    const name = `Live client ${uid()}`;
    const reads: string[] = [];
    page.on('request', (r) => r.url().includes('/clients/listClients') && reads.push(r.url()));
    await add(page, name);
    await page.waitForTimeout(3000);
    expect(reads).toEqual([]);
    await expect(field).toHaveValue('Half typed');
    await page.keyboard.press('Escape');
    await expect(page.getByText(name).first()).toBeVisible();
  });
});
