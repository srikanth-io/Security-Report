import { test, expect, settle, seedEngagement, uid } from './fixtures';

// Report text, client contacts, linked findings, narrative counts, caption search, theme.
test.describe.serial('Report details', () => {
  const id = uid();
  const name = `Details ${id}`;
  let s: Awaited<ReturnType<typeof seedEngagement>>;

  test.beforeAll(async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL, storageState: 'e2e/.auth/user.json' });
    s = await seedEngagement(request, name, ['Open redirect on login', 'Verbose error page', 'Weak password rule']);
    await request.dispose();
  });

  test('report text is saved, printed, and can go back to the built-in wording', async ({ page, request }) => {
    const text = `Only for the ${id} team.`;
    await page.goto('/settings/reportText');
    const field = page.getByLabel('Distribution notice', { exact: true });
    await expect(field).toHaveAttribute('placeholder', /.{20,}/);
    await expect(page.getByRole('button', { name: 'Save report text' })).toBeDisabled();
    await field.fill(text);
    await page.getByRole('button', { name: 'Save report text' }).click();
    await expect(page.getByText('Report text saved').first()).toBeVisible();
    expect(await (await request.get(`/api/rounds/${s.roundId}/getReportHtml`)).text()).toContain(text);

    await page.getByRole('button', { name: 'Use the built-in wording for Distribution notice' }).click();
    await page.getByRole('button', { name: 'Save report text' }).click();
    await expect(page.getByRole('button', { name: 'Save report text' })).toBeDisabled();
    await page.reload();
    await expect(field).toHaveValue('');
  });

  test('a card that fails to load has its reload button at the top right', async ({ page, consoleErrors }) => {
    let down = true;
    await page.route('**/api/reportText/getReportText', (r) =>
      down ? r.fulfill({ status: 500, json: { rCode: 500, rObj: {}, rMsg: ['HTTP_500'], req_id: 'e2e' } }) : r.fallback(),
    );
    await page.goto('/settings/reportText');
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible({ timeout: 20_000 });
    const title = (await page.getByRole('heading', { name: 'Report text', level: 3 }).boundingBox())!;
    const message = (await page.getByRole('alert').first().boundingBox())!;
    const b = (await retry.boundingBox())!;
    expect(Math.abs(b.y - title.y)).toBeLessThan(12);
    expect(Math.abs(b.x + b.width - (message.x + message.width))).toBeLessThan(2);
    down = false;
    await retry.click();
    await expect(page.getByLabel('Retention notice', { exact: true })).toBeVisible();
    await expect(retry).toHaveCount(0);
    consoleErrors.length = 0; // the 500s above
  });

  test('client contacts and notes', async ({ page }) => {
    await page.goto(`/clients/${s.clientId}`);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const d = page.getByRole('dialog');
    await d.getByRole('button', { name: 'Add contact' }).click();
    await d.getByLabel('Email of contact 1').fill('not-an-address');
    await d.getByRole('button', { name: 'Save client' }).click();
    await expect(d.getByText('Enter the contact’s name.')).toBeVisible();
    await expect(d.getByText('Enter a valid email address.')).toBeVisible();
    await d.getByLabel('Name of contact 1').fill('Asha Rao');
    await d.getByLabel('Role of contact 1').fill('Security lead');
    await d.getByLabel('Email of contact 1').fill('asha@example.test');
    await d.getByRole('button', { name: 'Add contact' }).click(); // left empty: dropped
    await d.getByLabel('Notes').fill('Test after 18:00 only.');
    await d.getByRole('button', { name: 'Save client' }).click();
    await expect(d).toBeHidden();
    await expect(page.getByText('Asha Rao')).toBeVisible();
    await expect(page.getByRole('link', { name: 'asha@example.test' })).toBeVisible();
    await expect(page.getByText('Test after 18:00 only.')).toBeVisible();

    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(d.getByLabel('Name of contact 1')).toHaveValue('Asha Rao');
    await expect(d.getByLabel('Name of contact 2')).toHaveCount(0);
    await d.getByRole('button', { name: 'Remove contact 1' }).click();
    await d.getByRole('button', { name: 'Save client' }).click();
    await expect(page.getByText('No contacts yet. Use Edit to add one.')).toBeVisible();
  });

  test('sub-findings and related findings', async ({ page }) => {
    const [first, second] = s.findings;
    await page.goto(`/engagements/${s.engagementId}/rounds/${s.roundId}/findings/${first.id}`);
    await page.getByRole('button', { name: 'Add sub-finding' }).click();
    const d = page.getByRole('dialog');
    await expect(d.getByRole('heading', { name: `Add sub-finding to ${first.code}` })).toBeVisible();
    await d.getByLabel('Title', { exact: true }).fill('Redirect also on logout');
    await d.getByRole('button', { name: 'Add finding' }).click();
    const children = page.getByRole('region', { name: 'Sub-findings' });
    await expect(children.getByRole('link', { name: new RegExp(`${first.code}-A`) })).toBeVisible();

    await page.getByRole('button', { name: 'Choose related findings' }).click();
    await expect(d.getByText(first.code + ' ·')).toHaveCount(0);
    await d.getByText(new RegExp(`${second.code} ·`)).click();
    await d.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Related findings saved').first()).toBeVisible();
    const related = page.getByRole('region', { name: 'Related findings' });
    await related.getByRole('link', { name: new RegExp(second.code) }).click();
    // The other finding shows the same link.
    await expect(page.getByRole('region', { name: 'Related findings' }).getByRole('link', { name: new RegExp(first.code) })).toBeVisible();

    // The list keeps the sub-finding right under its parent.
    await page.goto(`/engagements/${s.engagementId}?tab=findings&round=${s.roundId}`);
    await expect(page.getByRole('row')).toHaveCount(5);
    const codes = await page.getByRole('rowheader').allInnerTexts();
    expect(codes[codes.indexOf(first.code) + 1]).toBe(`${first.code}-A`);
  });

  test('a parent can be chosen when adding a finding', async ({ page }) => {
    await page.goto(`/engagements/${s.engagementId}?tab=findings&round=${s.roundId}`);
    await page.getByRole('button', { name: 'Add finding' }).first().click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Title', { exact: true }).fill('Second page too');
    await d.getByRole('button', { name: 'Part of' }).click();
    await page.getByRole('option', { name: new RegExp(s.findings[1].code) }).click();
    await d.getByRole('button', { name: 'Add finding' }).click();
    await expect(page.getByRole('link', { name: new RegExp(`${s.findings[1].code}-A`) })).toBeVisible();
  });

  test('narrative counts are inserted as tokens and print as numbers', async ({ page, request }) => {
    await page.goto(`/engagements/${s.engagementId}?tab=narrative&round=${s.roundId}`);
    const box = page.getByRole('textbox', { name: 'Executive summary' });
    await box.fill('We found  open issues.');
    await box.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(9, 9));
    await page.getByRole('button', { name: 'Insert a count' }).click();
    await page.getByRole('menuitem', { name: /Live findings/ }).click();
    await expect(box).toHaveValue('We found {{live}} open issues.');
    await expect(box).toBeFocused();
    await expect(page.getByText('We found 5 open issues.')).toBeVisible();
    await box.press('End');
    await box.pressSequentially(' {{nope}}');
    await expect(page.getByText(/Not a known count.*nope/)).toBeVisible();
    await box.fill('We found {{live}} open issues.');
    await page.getByRole('button', { name: 'Save narrative' }).click();
    await expect(page.getByText('Narrative saved').first()).toBeVisible();
    expect(await (await request.get(`/api/rounds/${s.roundId}/getReportHtml`)).text()).toContain('We found 5 open issues.');
  });

  test('the theme follows the account', async ({ page, browser, baseURL }) => {
    await page.goto('/');
    await settle(page);
    const saved = page.waitForResponse((r) => r.url().includes('/profile/updateProfile') && r.request().method() === 'PATCH');
    const isDark = () => page.locator('html').evaluate((e) => e.classList.contains('dark'));
    const before = await isDark();
    await page.getByRole('button', { name: /theme|dark|light/i }).first().click();
    expect((await saved).ok()).toBe(true);
    await expect.poll(isDark).toBe(!before);

    // Another browser with nothing stored on the device.
    const other = await browser.newContext({ baseURL, storageState: 'e2e/.auth/user.json' });
    await other.addInitScript(() => sessionStorage.getItem('seen') ?? (localStorage.removeItem('security-report-theme'), sessionStorage.setItem('seen', '1')));
    const p = await other.newPage();
    await p.goto('/');
    await expect.poll(() => p.locator('html').evaluate((e) => e.classList.contains('dark'))).toBe(!before);
    await other.close();

    const back = page.waitForResponse((r) => r.url().includes('/profile/updateProfile'));
    await page.getByRole('button', { name: /theme|dark|light/i }).first().click();
    await back;
  });
});
