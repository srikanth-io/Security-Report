import path from 'node:path';
import fs from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, settle, uid, USER } from './fixtures';

/** With a photo set, the picker is behind the photo viewer. */
async function openPhotoPicker(page: Page) {
  const view = page.getByRole('button', { name: 'View photo' });
  if (await view.count()) {
    await view.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Upload photo' }).click();
  } else {
    await page.getByRole('button', { name: 'Upload photo' }).click();
  }
}

test.describe('Settings', () => {
  test('settings sections are reachable from the vertical nav', async ({ page }) => {
    await page.goto('/settings');
    for (const s of ['Glossary', 'References', 'Account', 'Backup', 'Audit log']) {
      await page.getByRole('tab', { name: s }).click();
      await expect(page).toHaveURL(/\/settings/);
      await expect(page.getByRole('tab', { name: s })).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('API tokens: created with the password, shown once, revoked', async ({ page }) => {
    const name = `Agent ${uid()}`;
    await page.goto('/settings/apiTokens');
    await settle(page);
    await page.getByRole('button', { name: 'Create token' }).click();
    const form = page.getByRole('dialog', { name: 'Create API token' });
    await expect(form.getByText(/sent to its AI provider/)).toBeVisible();
    await form.getByLabel('Name').fill(name);
    await form.getByLabel('Your password').fill(USER.password);
    await form.getByRole('button', { name: 'Create token' }).click();

    const made = page.getByRole('dialog', { name: 'Token created' });
    const token = await made.getByLabel('API token').inputValue();
    expect(token).toMatch(/^srm_/);
    await expect(made.getByLabel('MCP address')).toHaveValue(`${new URL(page.url()).origin}/api/mcp`);
    await page.keyboard.press('Escape');
    await expect(made).toHaveCount(0);

    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row).toContainText('Read only');
    await page.reload();
    await expect(row).toBeVisible();
    expect(await page.content()).not.toContain(token);
    await row.hover();
    await row.getByRole('button', { name: `Revoke ${name}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(row).toHaveCount(0);
  });

  test('account: profile changes are saved', async ({ page }) => {
    const job = `Pentester ${uid()}`;
    await page.goto('/settings/account');
    await settle(page);
    await page.getByLabel('Job title').fill(job);
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Job title')).toHaveValue(job);
  });

  test('account: profile photo is cropped then uploaded', async ({ page }, testInfo) => {
    fs.mkdirSync(testInfo.outputDir, { recursive: true });
    const png = path.join(testInfo.outputDir, 'avatar.png');
    fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
    await page.goto('/settings/account');
    await settle(page);
    const chooser = page.waitForEvent('filechooser');
    await openPhotoPicker(page);
    await (await chooser).setFiles(png);
    const crop = page.getByRole('dialog', { name: 'Crop your photo' });
    await expect(crop).toBeVisible();
    await crop.getByRole('button', { name: /save photo/i }).click();
    await expect(crop).toHaveCount(0);
    await expect(page.getByText('Photo uploaded').first()).toBeVisible();
    await expect(page.getByRole('img', { name: 'Profile photo' }).first()).toBeVisible();
  });

  test('account: a non-image file is refused before upload', async ({ page }, testInfo) => {
    fs.mkdirSync(testInfo.outputDir, { recursive: true });
    const txt = path.join(testInfo.outputDir, 'notes.txt');
    fs.writeFileSync(txt, 'not an image');
    await page.goto('/settings/account');
    await settle(page);
    const chooser = page.waitForEvent('filechooser');
    await openPhotoPicker(page);
    await (await chooser).setFiles(txt);
    await expect(page.getByText(/PNG, JPEG or GIF/).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Crop your photo' })).toHaveCount(0);
  });

  test('glossary: add a term', async ({ page }) => {
    const term = `E2ETerm${uid()}`;
    await page.goto('/settings/glossary');
    await settle(page);
    await page.getByRole('button', { name: 'Add', exact: true }).first().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('Term', { exact: true }).fill(term);
    await sheet.getByLabel('Definition', { exact: true }).fill('A term added by the e2e suite.');
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText(term).first()).toBeVisible();
  });

  test('backup: needs a 12+ character passphrase (no archive written)', async ({ page }) => {
    await page.goto('/settings/backup');
    await settle(page);
    await expect(page.getByLabel('Save to folder')).not.toHaveValue('');
    await page.getByLabel('Archive passphrase').fill('short');
    const btn = page.getByRole('button', { name: 'Back up now' });
    const disabled = await btn.isDisabled();
    if (!disabled) {
      await btn.click();
      await expect(page.getByText(/12 characters/).first()).toBeVisible();
    }
  });

  test('audit log lists recent actions', async ({ page }) => {
    await page.goto('/settings/audit');
    await settle(page);
    await expect(page.getByRole('table').or(page.getByRole('list')).first()).toBeVisible();
  });
});
