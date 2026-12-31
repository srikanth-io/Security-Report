import { test, expect, seedEngagement, settle, uid } from './fixtures';

// What is typed stays through a refresh or the back button until it is saved.
test.describe('Kept drafts', () => {
  const back = (page: import('@playwright/test').Page) => page.getByText('Your unsaved text is back.');

  test('a finding keeps its text through a refresh and the back button, and Save ends the draft', async ({ page, request }) => {
    const s = await seedEngagement(request, `Draft ${uid()}`, ['Stored finding title']);
    const url = `/engagements/${s.engagementId}/rounds/${s.roundId}/findings/${s.findings[0].id}`;
    await page.goto('/clients');
    await settle(page);
    await page.goto(url);
    await settle(page);
    const title = page.locator('input[value="Stored finding title"]').first();
    const id = await title.getAttribute('id');
    const field = page.locator(`[id="${id}"]`);
    await field.fill('Typed but not saved');

    await page.reload();
    await settle(page);
    await expect(field).toHaveValue('Typed but not saved');
    await expect(back(page)).toBeVisible();
    // The record itself has not changed.
    const stored = await (await request.get(`/api/findings/getFinding/${s.findings[0].id}`)).json();
    expect(stored.rObj.title).toBe('Stored finding title');

    await page.goBack();
    await settle(page);
    await page.goForward();
    await settle(page);
    await expect(field).toHaveValue('Typed but not saved');

    await page.locator('textarea').first().fill('What is wrong.');
    await page.getByRole('button', { name: /^Save/ }).first().click();
    await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('draft:')).length)).toBe(0);
    await page.reload();
    await settle(page);
    await expect(field).toHaveValue('Typed but not saved');
    await expect(back(page)).toHaveCount(0);
  });

  test('Discard brings the stored text back', async ({ page }) => {
    await page.goto('/checklists?checklist=new');
    await settle(page);
    const name = page.locator('input').first();
    await name.fill('Half a checklist');
    await page.reload();
    await settle(page);
    await expect(name).toHaveValue('Half a checklist');
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(name).toHaveValue('');
    await page.reload();
    await settle(page);
    await expect(name).toHaveValue('');
  });

  test('the engagement wizard returns to the same step', async ({ page, request }) => {
    const s = await seedEngagement(request, `Wizard ${uid()}`, []);
    await page.goto(`/engagements/new?clientId=${s.clientId}`);
    await settle(page);
    await page.getByLabel('Engagement title').fill('Wizard draft');
    await page.getByLabel('Target name').fill('Portal');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Prepared by').fill('A tester');
    await page.reload();
    await settle(page);
    await expect(page.getByLabel('Prepared by')).toHaveValue('A tester');
  });

  test('a dialog keeps its text through a refresh, and closing it throws the text away', async ({ page }) => {
    const open = async () => {
      await settle(page);
      await page.getByRole('button', { name: 'Add client' }).first().click();
      return page.getByRole('dialog').getByLabel('Client name');
    };
    await page.goto('/clients');
    await (await open()).fill('Half a client');
    await page.reload();
    await expect(await open()).toHaveValue('Half a client');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(await open()).toHaveValue('');
  });

  test('a list row being added opens again', async ({ page }) => {
    await page.goto('/settings/glossary');
    await settle(page);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    const field = page.locator('[data-edit-row] input, [role=dialog] input').first();
    await field.fill('Half a term');
    await page.reload();
    await settle(page);
    await expect(field).toHaveValue('Half a term');
  });

  test('a caption being typed is back with the cursor in it, and leaving the field saves it', async ({ page, request }) => {
    const s = await seedEngagement(request, `Caption ${uid()}`, ['Has evidence']);
    await page.goto(`/engagements/${s.engagementId}/rounds/${s.roundId}/findings/${s.findings[0].id}`);
    await settle(page);
    const tab = page.getByRole('tab', { name: /Evidence/ });
    await tab.click();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    await page.getByRole('tabpanel', { name: /Evidence/ }).locator('input[type=file]').setInputFiles({ name: 'proof.png', mimeType: 'image/png', buffer: png });
    const caption = page.getByLabel('Caption', { exact: true });
    await caption.fill('Half a caption');
    await page.reload();
    await settle(page);
    await tab.click();
    await expect(caption).toHaveValue('Half a caption');
    await expect(caption).toBeFocused();
    const saved = page.waitForResponse(/updateEvidence/);
    await page.keyboard.press('Tab');
    expect((await saved).status()).toBe(200);
  });

  for (const [name, path, field] of [
    ['the profile', '/settings/account', '#profile-job-title'],
    ['the report text', '/settings/reportText', 'textarea'],
  ] as const) {
    test(`${name} keeps its text through a refresh`, async ({ page }) => {
      await page.goto(path);
      await settle(page);
      const input = page.locator(field).first();
      await input.fill('Half typed text');
      await page.reload();
      await settle(page);
      await expect(input).toHaveValue('Half typed text');
    });
  }

  test('sign-out leaves no draft behind', async ({ page }) => {
    await page.goto('/checklists?checklist=new');
    await settle(page);
    await page.locator('input').first().fill('Private text');
    const kept = () => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('draft:')).length);
    expect(await kept()).toBe(1);
    // The other tests share this session, so only the answer is faked.
    await page.route('**/api/auth/logout', (r) => r.fulfill({ json: { rObj: { ok: true } } }));
    await page.getByRole('button', { name: 'Open profile menu' }).click();
    await page.getByRole('menuitem', { name: /sign out/i }).or(page.getByRole('button', { name: /sign out/i })).first().click();
    await expect.poll(kept).toBe(0);
  });
});
