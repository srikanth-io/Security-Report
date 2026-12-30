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

// There are no built-in checklists: every checklist is the company's own.
test.describe.serial('Checklists', () => {
  const name = `E2E checklist ${uid()}`;
  test('a checklist made by the company is listed and opens for editing', async ({ page }) => {
    const res = await page.request.post('/api/checklists/createChecklist', {
      data: { name, framework: 'OWASP Top 10:2025', items: [{ code: 'C-01', title: 'Access control on object IDs' }] },
    });
    expect(res.ok()).toBeTruthy();
    await page.goto('/checklists');
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('#cl-name')).toHaveValue(name);
  });
  test('import a checklist from a CSV', async ({ page }) => {
    const imported = `E2E import ${uid()}`;
    const csv = [
      'Code,Test case,Phase,OWASP,Result,Group',
      'I-01,"Object IDs, other users",Authorization,A01:2025,fail,IDOR',
      'i-01,Same code again,,,,',
      ',No code,,,,',
      'I-02,Login rate limit,Authentication,A07:2025,,',
    ].join('\r\n');
    await page.goto('/checklists');
    await page.getByRole('button', { name: 'Import checklist' }).click();
    const dialog = page.getByRole('dialog');
    const input = dialog.locator('input[type=file]');
    await input.setInputFiles({ name: 'wrong.csv', mimeType: 'text/csv', buffer: Buffer.from('A,B\n1,2') });
    await expect(dialog.getByText('Missing column: Code, Test case.', { exact: false })).toBeVisible();
    await input.setInputFiles({ name: 'web.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await expect(dialog.getByText('2 test cases read from web.csv')).toBeVisible();
    await expect(dialog.getByText('1 row with a repeated code will be skipped.')).toBeVisible();
    await expect(dialog.getByText('1 row without a code or name will be skipped.')).toBeVisible();
    await dialog.getByLabel('Name', { exact: true }).fill(imported);
    await dialog.getByLabel('Framework', { exact: true }).fill('Custom');
    await dialog.getByRole('button', { name: 'Import 2 test cases' }).click();
    await expect(page.locator('#cl-name')).toHaveValue(imported);
    await expect(page.locator('#cl-title-0')).toHaveValue('Object IDs, other users');
    await expect(page.locator('#cl-phase-0')).toHaveValue('Authorization');
    await expect(page.locator('#cl-cat-0')).toHaveValue('IDOR');
    await expect(page.locator('#cl-code-1')).toHaveValue('I-02');
  });
  test('duplicate a checklist', async ({ page }) => {
    await page.goto('/checklists');
    const before = await page.getByRole('button', { name: 'Duplicate' }).count();
    await page.getByRole('button', { name: 'Duplicate' }).first().click();
    await expect.poll(() => page.getByRole('button', { name: 'Duplicate' }).count()).toBeGreaterThan(before);
  });
});
