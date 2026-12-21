import { test, expect, settle, uid } from './fixtures';

test.describe.serial('Library templates', () => {
  const name = `E2E template ${uid()}`;
  test('create a template', async ({ page }) => {
    await page.goto('/library');
    await page.getByRole('link', { name: 'New template' }).first().click();
    await expect(page.getByRole('heading', { name: 'New template', level: 1 })).toBeVisible();
    await page.getByLabel('Title', { exact: true }).fill(name);
    await page.getByPlaceholder('One paragraph of description.').fill('Reusable description text.');
    await page.getByPlaceholder('Why this matters to the business.').first().fill('Attackers can read other users data.');
    await page.getByPlaceholder('What to do, in the imperative.').first().fill('Check ownership on every request.');
    await page.getByRole('button', { name: 'Save template' }).click();
    await expect(page).toHaveURL(/\/library$/);
    await expect(page.getByText(name).first()).toBeVisible();
  });
  test('search templates on Enter', async ({ page }) => {
    await page.goto('/library');
    await settle(page);
    const s = page.getByRole('searchbox').first();
    await s.fill('zz-nothing');
    await expect(page.getByText(name).first()).toBeVisible();
    await s.press('Enter');
    await expect(page.getByText(name)).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.getByText(name).first()).toBeVisible();
  });
});

test.describe('Checklists', () => {
  test('built-in checklists are listed and can be viewed', async ({ page }) => {
    await page.goto('/checklists');
    for (const c of ['OWASP API Security Top 10:2023', 'OWASP Top 10:2025 — Web application', 'Reconnaissance & enumeration (PTES)']) {
      await expect(page.getByRole('button', { name: c, exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: 'View' }).first().click();
    await expect(page.getByRole('dialog').or(page.getByRole('heading', { level: 1 })).first()).toBeVisible();
  });
  test('duplicate a built-in checklist', async ({ page }) => {
    await page.goto('/checklists');
    const before = await page.getByRole('button', { name: 'Duplicate' }).count();
    await page.getByRole('button', { name: 'Duplicate' }).first().click();
    await expect.poll(() => page.getByRole('button', { name: 'Duplicate' }).count()).toBeGreaterThan(before);
  });
});
