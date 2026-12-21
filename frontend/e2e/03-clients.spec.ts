import { test, expect, settle, uid } from './fixtures';

test.describe.serial('Clients', () => {
  const id = uid().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const name = `E2E Client ${id}`;
  const code = `E${id}`.slice(0, 6);

  test('add a client', async ({ page }) => {
    await page.goto('/clients');
    await page.getByRole('button', { name: 'Add client' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Client name').fill(name);
    await dialog.getByLabel('Short code').fill(code);
    await dialog.getByRole('button', { name: 'Save client' }).click();
    await expect(page.getByText('Client added').first()).toBeVisible();
    await expect(page.getByRole('cell', { name }).or(page.getByRole('link', { name })).first()).toBeVisible();
  });

  test('short code is validated', async ({ page }) => {
    await page.goto('/clients');
    await page.getByRole('button', { name: 'Add client' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Client name').fill('Invalid code client');
    await dialog.getByLabel('Short code').fill('bad code!');
    await dialog.getByRole('button', { name: 'Save client' }).click();
    await expect(dialog.getByText('Use 2 to 8 capital letters or digits.')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('search runs on Enter only, and the clear button resets it', async ({ page }) => {
    await page.goto('/clients');
    await settle(page);
    const search = page.getByRole('searchbox', { name: 'Search clients' }).or(page.getByLabel('Search clients')).first();
    await search.fill('zz-no-such-client');
    // Typing alone does not filter.
    await expect(page.getByText(name).first()).toBeVisible();
    await search.press('Enter');
    await expect(page.getByText('No clients match')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await expect(page.getByText(name).first()).toBeVisible();
  });

  test('open the client detail page', async ({ page }) => {
    await page.goto('/clients');
    await page.getByText(name).first().click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(page.getByText(new RegExp(`Code ${code}`))).toBeVisible();
  });

  test('edit the client', async ({ page }) => {
    await page.goto('/clients');
    await page.getByRole('button', { name: `Actions for ${name}` }).click();
    await page.getByRole('menuitem', { name: /edit/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Client name').fill(`${name} Ltd`);
    await dialog.getByRole('button', { name: 'Save client' }).click();
    await expect(page.getByText('Client saved').first()).toBeVisible();
    await expect(page.getByText(`${name} Ltd`).first()).toBeVisible();
  });

  test('delete asks for confirmation, then removes the client', async ({ page }) => {
    await page.goto('/clients');
    await page.getByRole('button', { name: `Actions for ${name} Ltd` }).click();
    await page.getByRole('menuitem', { name: /delete/i }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText(`Delete ${name} Ltd?`);
    await confirm.getByRole('button', { name: 'Delete client' }).click();
    await expect(page.getByText('Client deleted').first()).toBeVisible();
    await expect(page.getByText(`${name} Ltd`)).toHaveCount(0);
  });
});
