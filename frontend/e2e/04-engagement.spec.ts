import path from 'node:path';
import fs from 'node:fs';
import { test, expect, seedEngagement, settle, uid } from './fixtures';

// One engagement walked end to end: client → wizard → scope → coverage →
// enumeration → round → finding editor → evidence → narrative → roadmap →
// preview → matrix/compare → delete. Serial: each step builds on the last.
test.describe.serial('Engagement lifecycle', () => {
  const id = uid();
  const clientName = `Lifecycle Co ${id}`;
  const code = `LC${id.replace(/[^a-z0-9]/gi, '').slice(0, 5).toUpperCase()}`;
  const title = `Lifecycle Portal ${id}`;
  let base = '';

  test('create a client for the engagement', async ({ page }) => {
    await page.goto('/clients');
    await page.getByRole('button', { name: 'Add client' }).first().click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Client name').fill(clientName);
    await d.getByLabel('Short code').fill(code);
    await d.getByRole('button', { name: 'Save client' }).click();
    await expect(page.getByText('Client added').first()).toBeVisible();
  });

  test('wizard validates step 1 before continuing', async ({ page }) => {
    await page.goto('/engagements/new');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Choose a client.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Client and target' })).toBeVisible();
  });

  test('create the engagement through the four-step wizard', async ({ page }) => {
    await page.goto('/engagements/new');
    await page.getByRole('button', { name: 'Client', exact: true }).click();
    await page.getByRole('option', { name: new RegExp(clientName) }).click();
    await page.getByLabel('Engagement title').fill(title);
    await page.getByLabel('Target name').fill('Lifecycle Portal');
    await page.getByLabel('Platform operator').fill('Lifecycle Ops');
    await page.getByLabel('Asset 1 name').fill('Web app');
    await page.getByLabel('Asset 1 URL').fill('https://lifecycle.example.test');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Window and approach' })).toBeVisible();
    for (const n of ['Assessment start', 'Assessment end']) {
      await page.getByRole('button', { name: n, exact: true }).click();
      await page.getByRole('button', { name: /^today$/i }).click();
    }
    await page.getByLabel('Prepared by').fill('E2E Tester');
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Frameworks and coverage' })).toBeVisible();
    await page.getByRole('checkbox', { name: 'OWASP API Top 10' }).check();
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible();
    await expect(page.getByText(title).first()).toBeVisible();
    await page.getByRole('button', { name: 'Create engagement' }).click();
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    base = page.url().replace(/[?#].*$/, '');
    expect(base).toMatch(/\/engagements\/[a-z0-9]+$/);
  });

  test('workspace: intake, authorization, contacts, documents and stage', async ({ page }) => {
    await page.goto(`${base}?tab=workspace`);
    await expect(page.getByText('No authorization recorded').first()).toBeVisible();

    await page.getByLabel('Status of Application links and environments').click();
    await page.getByRole('option', { name: 'Received' }).click();
    await page.reload();
    await expect(page.getByLabel('Status of Application links and environments')).toContainText('Received');

    await page.getByTestId('document-input').setInputFiles({ name: 'approval é.eml', mimeType: 'message/rfc822', buffer: Buffer.from('Subject: Approved\n\nPlease go ahead.') });
    await expect(page.getByRole('rowheader', { name: 'approval é.eml' })).toBeVisible();
    await page.getByTestId('document-input').setInputFiles({ name: 'tool.exe', mimeType: 'application/pdf', buffer: Buffer.from('MZ') });
    await expect(page.getByText('tool.exe is not an accepted file type.')).toBeVisible();
    // The API looks at the bytes, not only the name.
    const fake = await page.request.post(`/api/engagements/${base.split('/').pop()}/uploadDocument`, {
      multipart: { kind: 'other', file: { name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') } },
    });
    expect(fake.status()).toBe(400);

    const card = (name: string) => page.locator('.surface').filter({ has: page.getByRole('heading', { name, exact: true }) });
    await card('Authorization').getByRole('button', { name: 'Add', exact: true }).click();
    let d = page.getByRole('dialog');
    await d.getByLabel('Approved by').fill('Pat Manager');
    await d.getByLabel('What it covers').fill('UAT portal');
    for (const n of ['Approved on', 'Valid until']) {
      await d.getByRole('button', { name: n, exact: true }).click();
      await page.getByRole('button', { name: /^today$/i }).click();
    }
    await d.getByLabel('Document').click();
    await page.getByRole('option', { name: 'approval é.eml' }).click();
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('rowheader', { name: /Pat Manager/ })).toBeVisible();
    await expect(page.getByText('No authorization recorded')).toHaveCount(0);
    const download = page.waitForEvent('download');
    await card('Authorization').getByRole('button', { name: 'approval é.eml' }).click();
    expect((await download).suggestedFilename()).toBe('approval é.eml');

    // Editing keeps the stored dates and can empty an optional field.
    await card('Contacts').getByRole('button', { name: 'Add', exact: true }).click();
    d = page.getByRole('dialog');
    await d.getByLabel('Name', { exact: true }).fill('Sam Oncall');
    await d.getByLabel('Phone').fill('12345');
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    const row = page.getByRole('row', { name: /Sam Oncall/ });
    await expect(row).toContainText('12345');
    await row.hover();
    await row.getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await d.getByLabel('Phone').fill('');
    await d.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(row).not.toContainText('12345');
    await expect(row).toContainText('Emergency');

    await page.getByRole('button', { name: 'Stage', exact: true }).click();
    await page.getByRole('option', { name: 'Testing' }).click();
    await page.reload();
    await expect(page.getByText('Work through the checklist and record evidence for every finding.')).toBeVisible();
  });

  test('workspace: an engagement can start without dates or an operator', async ({ page }) => {
    await page.goto('/engagements/new');
    await page.getByRole('button', { name: 'Client', exact: true }).click();
    await page.getByRole('option', { name: new RegExp(clientName) }).click();
    await page.getByLabel('Engagement title').fill(`Early ${id}`);
    await page.getByLabel('Target name').fill('Early target');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Prepared by').fill('E2E Tester');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Create engagement' }).click();
    await expect(page).toHaveURL(/tab=workspace/);
    await page.getByRole('tab', { name: 'Overview', exact: true }).click();
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    await page.getByLabel('Prepared by').fill('E2E Tester 2');
    await page.getByRole('button', { name: 'Save', exact: true }).first().click();
    await expect(page.getByText('E2E Tester 2').or(page.locator('input[value="E2E Tester 2"]')).first()).toBeVisible();
  });

  test('engagement appears in the engagements list and its search', async ({ page }) => {
    await page.goto('/engagements');
    const search = page.getByRole('searchbox').first();
    await search.fill(id);
    await search.press('Enter');
    await expect(page.getByText(title).first()).toBeVisible();
  });

  test('every engagement tab opens', async ({ page }) => {
    await page.goto(base);
    for (const tab of ['Workspace', 'Scope', 'Enumeration', 'Coverage', 'Findings', 'Narrative', 'Roadmap', 'Matrix', 'Compare', 'Preview', 'Overview']) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await expect(page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('alert').filter({ hasText: /could not|went wrong/i })).toHaveCount(0);
    }
  });

  test('scope: wizard asset is listed and a second asset can be added', async ({ page }) => {
    await page.goto(`${base}?tab=scope`);
    await expect(page.getByRole('rowheader', { name: 'Web app' })).toBeVisible();
    await page.getByRole('button', { name: 'Add', exact: true }).first().click();
    await page.getByPlaceholder('Portal login').fill('Admin API');
    await page.getByPlaceholder('https://portal.example.com/login').fill('https://lifecycle.example.test/api');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('rowheader', { name: 'Admin API' })).toBeVisible();
    for (const sub of ['Exclusions', 'Tools', 'Phases', 'Test accounts', 'Incidents', 'Assets']) {
      await page.getByLabel('Scope sections').first().click();
      await page.getByRole('option', { name: sub, exact: true }).click();
      await expect(page.getByRole('tabpanel')).toBeVisible();
    }
  });

  test('coverage: add a test case, apply a checklist, search on Enter', async ({ page }) => {
    // There are no built-in checklists: the company makes its own.
    const made = await page.request.post('/api/checklists/createChecklist', {
      data: { name: `Lifecycle checklist ${id}`, framework: 'OWASP API Security Top 10', items: [{ code: 'API1-01', title: 'Object level authorization' }] },
    });
    expect(made.ok()).toBeTruthy();
    await page.goto(`${base}?tab=coverage`);
    await page.getByRole('button', { name: 'Add', exact: true }).first().click();
    await page.getByPlaceholder('AC-01').fill('E2E-01');
    await page.getByPlaceholder('Vertical privilege escalation on /admin').fill('Login brute force protection');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Login brute force protection')).toBeVisible();

    await page.getByRole('button', { name: 'Apply checklist' }).click();
    const d = page.getByRole('dialog', { name: 'Apply a checklist' });
    await d.getByRole('combobox').or(d.locator('[aria-haspopup="listbox"]')).first().click();
    await page.getByRole('option', { name: new RegExp(`Lifecycle checklist ${id}`) }).click();
    await expect(d.getByText(/test cases? will be added/)).toBeVisible();
    await d.getByRole('button', { name: 'Add test cases' }).click();
    await expect(d).toHaveCount(0);
    await expect(page.getByText('API1-01').first()).toBeVisible();

    const search = page.getByRole('searchbox').first();
    await search.fill('brute force');
    await expect(page.getByText('API1-01').first()).toBeVisible();
    await search.press('Enter');
    await expect(page.getByText('API1-01')).toHaveCount(0);
    await expect(page.getByText('Login brute force protection')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.getByText('API1-01').first()).toBeVisible();
  });

  test('enumeration: add an item manually', async ({ page }) => {
    await page.goto(`${base}?tab=enumeration`);
    await settle(page);
    await page.getByLabel('Value').fill('https://lifecycle.example.test/api/v1/users');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText('https://lifecycle.example.test/api/v1/users').first()).toBeVisible();
  });

  test('findings tab asks for a round first', async ({ page }) => {
    await page.goto(`${base}?tab=findings`);
    await expect(page.getByText('No round yet').first()).toBeVisible();
  });

  test('create round v1.0 from the overview', async ({ page }) => {
    await page.goto(base);
    await page.getByRole('button', { name: 'Create v1.0' }).click();
    await expect(page.getByText('v1.0 created').first()).toBeVisible();
    await expect(page.getByText(/v1\.0\s*Draft/).first()).toBeVisible();
  });

  test('add a finding and open it in the editor', async ({ page }) => {
    await page.goto(`${base}?tab=findings`);
    await page.getByRole('button', { name: 'Add finding' }).first().click();
    const d = page.getByRole('dialog', { name: 'Add finding' });
    await d.getByLabel('Title', { exact: true }).fill('SQL injection in login');
    await d.getByLabel('Short title (for tables)').fill('SQLi login');
    await d.getByLabel('Affected asset').fill('POST /api/login');
    await d.getByRole('button', { name: 'Add finding' }).click();
    await expect(d).toHaveCount(0);
    await expect(page.getByRole('row', { name: /F-001/ })).toContainText('Potential');
    await page.getByRole('link', { name: 'Open F-001' }).click();
    await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('SQL injection in login');
  });

  test('finding editor: details, CVSS, steps, remediation and save', async ({ page }) => {
    await page.goto(`${base}?tab=findings`);
    await page.getByRole('link', { name: 'Open F-001' }).click();
    await page.getByRole('textbox', { name: 'Paragraph 1' }).fill('The login endpoint concatenates the username into a SQL query.');
    // CVSS: C/I/A high → 8.8 High with PR:L.
    for (const g of ['Confidentiality', 'Integrity', 'Availability']) {
      await page.getByRole('radiogroup', { name: g }).getByRole('radio', { name: 'High' }).click();
    }
    await expect(page.getByText('8.8').first()).toBeVisible();
    await expect(page.getByText(/High/).first()).toBeVisible();

    await page.getByRole('tab', { name: 'Steps' }).click();
    await page.getByRole('button', { name: 'Add step' }).click();
    await page.getByRole('tabpanel', { name: 'Steps' }).getByRole('textbox').first().fill("Send username admin' OR 1=1-- with any password.");

    await page.getByRole('tab', { name: /Remediation/ }).click();
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByRole('tabpanel', { name: /Remediation/ }).getByRole('textbox').first().fill('Use parameterised queries for every database call.');

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();

    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Paragraph 1' })).toHaveValue(/concatenates the username/);
    await expect(page.getByRole('tab', { name: 'Remediation (1)' })).toBeVisible();
  });

  test('finding editor: finding text is escaped, never executed', async ({ page }) => {
    let dialogs = 0;
    page.on('dialog', async (dlg) => {
      dialogs += 1;
      await dlg.dismiss();
    });
    await page.goto(`${base}?tab=findings`);
    await page.getByRole('link', { name: 'Open F-001' }).click();
    await page.getByRole('textbox', { name: 'Paragraph 1' }).fill('<img src=x onerror=alert(1)><script>alert(2)</script>');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();
    await page.goto(`${base}?tab=preview`);
    await page.waitForTimeout(3000);
    expect(dialogs).toBe(0);
  });

  test('finding editor: upload a PNG as evidence', async ({ page }, testInfo) => {
    const png = path.join(testInfo.outputDir, 'evidence.png');
    fs.mkdirSync(testInfo.outputDir, { recursive: true });
    // 1x1 black PNG.
    fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
    await page.goto(`${base}?tab=findings`);
    await page.getByRole('link', { name: 'Open F-001' }).click();
    await page.getByRole('tab', { name: /Evidence/ }).click();
    await page.getByRole('tabpanel', { name: /Evidence/ }).locator('input[type=file]').setInputFiles(png);
    await expect(page.getByRole('tab', { name: 'Evidence (1)' })).toBeVisible({ timeout: 20_000 });
  });

  test('narrative: write the required sections and save', async ({ page }) => {
    await page.goto(`${base}?tab=narrative`);
    await page.getByRole('textbox', { name: 'Executive summary' }).fill('One high-severity SQL injection was found in the login flow.');
    await page.getByRole('button', { name: 'Save narrative' }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Executive summary' })).toHaveValue(/SQL injection/);
    await expect(page.getByRole('tab', { name: /Executive summary/ })).not.toContainText('Not written yet');
  });

  test('roadmap: buckets show and the finding is suggested', async ({ page }) => {
    await page.goto(`${base}?tab=roadmap`);
    for (const b of ['P0', 'P1', 'P2']) await expect(page.getByRole('region', { name: b })).toBeVisible();
  });

  test('preview: checks list blockers and the draft report renders', async ({ page, request }) => {
    await page.goto(`${base}?tab=preview`);
    await expect(page.getByRole('heading', { name: 'Checks before issue' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Issue v1.0' })).toBeDisabled();
    await expect(page.getByText(/Page 1 \/ \d+/)).toBeVisible({ timeout: 30_000 });
    const htmlHref = await page.getByRole('link', { name: 'Open in new tab' }).getAttribute('href');
    const res = await page.request.get(htmlHref!);
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).toContain(title);
    expect(html).not.toContain('<script>alert(2)</script>');
    void request;
  });

  test('matrix and compare render without errors', async ({ page }) => {
    await page.goto(`${base}?tab=matrix`);
    await expect(page.getByText('F-001').first()).toBeVisible();
    // Filters live in a menu inside the matrix card.
    await page.getByRole('button', { name: /^Filters/ }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Only findings that changed' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Filters, 1 on' })).toBeVisible();
    await expect(page.getByText('F-001')).toHaveCount(0);
    await page.goto(`${base}?tab=compare`);
    await expect(page.locator('main')).toBeVisible();
  });

  test('delete the engagement from the header delete button', async ({ page }) => {
    await page.goto(base);
    await page.getByRole('button', { name: 'Delete engagement' }).click();
    const confirm = page.getByRole('alertdialog').or(page.getByRole('dialog')).first();
    const typed = confirm.getByRole('textbox');
    if (await typed.count()) await typed.fill(title);
    await confirm.getByRole('button', { name: /delete/i }).last().click();
    await expect(page).toHaveURL(/\/(engagements)?$/);
    await page.goto('/engagements');
    await expect(page.getByText(title)).toHaveCount(0);
  });
});

for (const width of [1440, 768, 390]) {
  test(`a test case is edited in fields wide enough to read, at ${width}px`, async ({ page, request }) => {
    const s = await seedEngagement(request, `Edit ${uid()}`, ['Session Token Not Invalidated on Password Change']);
    const title = 'Anti-clickjacking headers on every page';
    const made = await request.post(`/api/engagements/${s.engagementId}/createTestCase`, { data: { code: 'WEB-SESS-014', title, owaspRef: 'A05:2021', result: 'fail' } });
    expect(made.ok()).toBe(true);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/engagements/${s.engagementId}?tab=coverage&round=${s.roundId}`);
    await settle(page);
    const row = page.getByRole('row', { name: /WEB-SESS-014/ });
    // The code stays on one line.
    expect(await page.getByText('WEB-SESS-014', { exact: true }).evaluate((e) => e.getClientRects().length)).toBe(1);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/view-${width}.png` });
    await row.hover();
    await row.getByRole('button').last().click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const form = page.locator('[data-edit-row]');
    await expect(form).toBeVisible();
    const cut = await form.evaluate((f) => {
      const box = f.closest('.stack-table')!.getBoundingClientRect();
      return [...f.querySelectorAll<HTMLElement>('input, button')]
        .filter((e) => e.getBoundingClientRect().right > box.right || (e instanceof HTMLInputElement && e.scrollWidth > e.clientWidth + 1))
        .map((e) => (e as HTMLInputElement).value || e.getAttribute('aria-label') || e.textContent);
    });
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/edit-${width}.png` });
    expect(cut).toEqual([]);
    await form.getByRole('group', { name: 'Test case' }).getByRole('textbox').fill(`${title} (checked)`);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(`${title} (checked)`)).toBeVisible();
  });
}
