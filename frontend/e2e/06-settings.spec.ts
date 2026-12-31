import { execFileSync } from 'node:child_process';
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

/** Unpacks a zip whose files are stored without compression, as the Claude extension's are. */
function unpack(zip: Buffer, dir: string) {
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50; ) {
    const size = zip.readUInt32LE(at + 18);
    const start = at + 30 + zip.readUInt16LE(at + 26);
    const file = path.join(dir, zip.toString('utf8', at + 30, start));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, zip.subarray(start, start + size));
    at = start + size;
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

    const row = page.getByRole('listitem').filter({ hasText: name });
    await expect(row).toContainText('Read only');
    await page.reload();
    await expect(row).toBeVisible();
    expect(await page.content()).not.toContain(token);
    await row.hover();
    await row.getByRole('button', { name: `Revoke ${name}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(row).toHaveCount(0);
  });

  test('Claude: connecting makes a write token and an extension that works', async ({ page }) => {
    const name = `Claude ${uid()}`;
    await page.goto('/settings/apiTokens');
    await settle(page);
    await page.getByRole('button', { name: 'Connect Claude', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Connect Claude' });
    await expect(form.getByLabel('Access')).toContainText('Read and write');
    await form.getByLabel('Name').fill(name);
    await form.getByLabel('Your password').fill(USER.password);
    await form.getByRole('button', { name: 'Continue' }).click();

    const made = page.getByRole('dialog', { name: 'Add it to Claude' });
    const token = await made.getByLabel('API token').inputValue();
    const address = `${new URL(page.url()).origin}/api/mcp`;
    const [download] = await Promise.all([page.waitForEvent('download'), made.locator('#connect-extension').click()]);
    expect(download.suggestedFilename()).toBe('security-reports-mcp.mcpb');

    // Unpacked and started the way Claude starts it.
    const dir = test.info().outputPath('extension');
    const file = await download.path();
    unpack(fs.readFileSync(file), dir);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    expect(manifest.user_config.url.default).toBe(address);
    expect(fs.readFileSync(file, 'utf8')).not.toContain(token);
    const messages = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    ];
    const run = (key: string) =>
      execFileSync(process.execPath, [path.join(dir, manifest.server.entry_point)], {
        input: messages.map((m) => JSON.stringify(m) + '\n').join(''),
        env: { ...process.env, SECURITY_REPORT_URL: address, SECURITY_REPORT_TOKEN: key },
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore'],
      })
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));
    const tools = run(token).find((a) => a.id === 2).result.tools.map((x: { name: string }) => x.name);
    expect(tools).toContain('create_finding');
    expect(run('srm_wrong').find((a) => a.id === 2).error.message).toMatch(/token is wrong/);

    await page.keyboard.press('Escape');
    const row = page.getByRole('listitem').filter({ hasText: name });
    await expect(row).toContainText('Read and write');
    await row.hover();
    await row.getByRole('button', { name: `Revoke ${name}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(row).toHaveCount(0);
  });

  test('other AI apps: each gets its own setup, with a token that works', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/settings/apiTokens');
    await settle(page);
    const address = `${new URL(page.url()).origin}/api/mcp`;
    const setups: Record<string, (text: string, link: string) => { url?: string; key?: string }> = {
      'Claude Code': (x) => ({ url: x.match(/Security-Reports-MCP (\S+)/)?.[1], key: x.match(/"Authorization: Bearer (\S+)"/)?.[1] }),
      'ChatGPT and Codex': (x) => ({ url: x.match(/url = "(.+)"/)?.[1], key: x.match(/"Authorization" = "Bearer (\S+)"/)?.[1] }),
      OpenCode: (x) => ({ url: x.match(/--url (\S+)/)?.[1], key: x.match(/"Authorization=Bearer (\S+)"/)?.[1] }),
      'Gemini CLI': (x) => ({ url: x.match(/Security-Reports-MCP (\S+)/)?.[1], key: x.match(/"Authorization: Bearer (\S+)"/)?.[1] }),
      Cursor: (x, link) => {
        const { url, headers } = JSON.parse(atob(new URL(link).searchParams.get('config')!));
        expect(JSON.parse(x).mcpServers['Security-Reports-MCP']).toEqual({ url, headers });
        return { url, key: headers.Authorization.slice(7) };
      },
      'VS Code': (x, link) => {
        const { name, ...server } = JSON.parse(decodeURIComponent(link.split('?')[1]!));
        expect(JSON.parse(x).servers[name]).toEqual(server);
        return { url: server.url, key: server.headers.Authorization.slice(7) };
      },
      'Another app': (x) => {
        const { url, headers } = JSON.parse(x).mcpServers['Security-Reports-MCP'];
        return { url, key: headers.Authorization.slice(7) };
      },
    };
    for (const [app, read] of Object.entries(setups)) {
      const toggle = page.getByRole('radio', { name: app, exact: true });
      await toggle.click();
      await expect(toggle).toBeChecked();
      await page.getByRole('button', { name: `Connect ${app}`, exact: true }).click();
      const form = page.getByRole('dialog', { name: `Connect ${app}` });
      await form.getByLabel('Your password').fill(USER.password);
      await form.getByRole('button', { name: 'Continue' }).click();
      const made = page.getByRole('dialog', { name: `Add it to ${app}` });
      const text = await made.locator('#connect-paste').inputValue();
      const link = made.locator('#connect-link');
      const { url, key } = read(text, (await link.count()) ? (await link.getAttribute('href'))! : '');
      expect(url, app).toBe(address);
      const answer = await page.request.post(url!, {
        headers: { authorization: `Bearer ${key}`, accept: 'application/json, text/event-stream' },
        data: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      });
      expect((await answer.json()).result.tools.length, app).toBeGreaterThan(10);
      await page.keyboard.press('Escape');
      await expect(made).toHaveCount(0);

      const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: app, exact: true }) }).first();
      await row.hover();
      await row.getByRole('button', { name: `Revoke ${app}` }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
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

  test('report templates: another one can be previewed, used and put back', async ({ page }) => {
    await page.goto('/settings/templates');
    for (const name of ['SwiftAnt Security Report', 'Fine Lines', 'Halftone']) {
      await expect(page.getByRole('button', { name: `Preview ${name}`, exact: true })).toBeAttached();
    }
    const use = async (name: string) => {
      await page.getByRole('listitem').filter({ hasText: name }).hover();
      await page.getByRole('button', { name: `Use ${name}`, exact: true }).click();
      await expect(page.getByRole('listitem').filter({ hasText: name }).getByText('In use')).toBeVisible();
    };
    for (const name of ['Fine Lines', 'Halftone']) {
      await page.getByRole('listitem').filter({ hasText: name }).hover();
      await page.getByRole('button', { name: `Preview ${name}`, exact: true }).click();
      const report = page.getByRole('dialog').frameLocator('iframe');
      await expect(report.getByRole('heading', { name: 'Document Control' })).toBeAttached();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await use(name);
    }
    await use('SwiftAnt Security Report');
  });

  test('audit log lists recent actions', async ({ page }) => {
    await page.goto('/settings/audit');
    await settle(page);
    await expect(page.getByRole('table').or(page.getByRole('list')).first()).toBeVisible();
  });
});
