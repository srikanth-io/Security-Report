import path from 'node:path';
import fs from 'node:fs';
import { test, expect, settle, uid } from './fixtures';

test.describe('Settings', () => {
  test('settings sections are reachable from the vertical nav', async ({ page }) => {
    await page.goto('/settings');
    for (const s of ['Glossary', 'References', 'Account', 'Backup', 'Audit log']) {
      await page.getByRole('tab', { name: s }).click();
      await expect(page).toHaveURL(/\/settings/);
      await expect(page.getByRole('tab', { name: s })).toHaveAttribute('aria-selected', 'true');
    }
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
    await page.getByRole('button', { name: 'Upload photo' }).click();
    await (await chooser).setFiles(png);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /save photo/i }).click();
    await expect(dialog).toHaveCount(0);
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
    await page.getByRole('button', { name: /upload photo|change photo/i }).first().click();
    await (await chooser).setFiles(txt);
    await expect(page.getByText(/PNG or JPEG/).first()).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('account: change password stays disabled until the rules pass', async ({ page }) => {
    await page.goto('/settings/account');
    const btn = page.getByRole('button', { name: 'Change password' });
    await expect(btn).toBeDisabled();
    await page.getByLabel('Current password').fill('whatever-123');
    await page.getByLabel('New password').fill('short');
    await expect(btn).toBeDisabled();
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
