import { test, expect, settle } from './fixtures';

test.describe('App shell and navigation', () => {
  test('every top-level route renders its heading', async ({ page }) => {
    const routes: Array<[string, string]> = [
      ['/', 'Dashboard'],
      ['/clients', 'Clients'],
      ['/engagements', 'Engagements'],
      ['/library', 'Library'],
      ['/checklists', 'Checklists'],
      ['/settings', 'Settings'],
      ['/engagements/new', 'New engagement'],
    ];
    for (const [path, heading] of routes) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    }
  });

  test('navbar links navigate', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const [link, heading] of [['Clients', 'Clients'], ['Library', 'Library'], ['Checklists', 'Checklists'], ['Dashboard', 'Dashboard']]) {
      await nav.getByRole('link', { name: link }).click();
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    }
  });

  test('breadcrumb steps are links back to their pages', async ({ page }) => {
    await page.goto('/settings/account');
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
    await crumbs.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings/);
    await crumbs.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  });

  test('theme toggle switches and persists across reloads', async ({ page }) => {
    await page.goto('/');
    await settle(page); // the account's own theme arrives with it
    const html = page.locator('html');
    // The class list also carries a marker while the switch animates.
    const theme = async () => ((await html.getAttribute('class')) ?? '').split(/\s+/).filter((c) => c === 'dark').join('');
    const before = await theme();
    await page.getByRole('button', { name: 'Switch theme' }).click();
    await expect.poll(theme).not.toBe(before);
    const after = await theme();
    await page.reload();
    await expect.poll(theme).toBe(after);
    await page.getByRole('button', { name: 'Switch theme' }).click();
  });

  test('command center opens with Ctrl+K, filters and navigates', async ({ page }) => {
    await page.goto('/');
    await settle(page);
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox').or(dialog.getByRole('textbox')).first().fill('library');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/library/);
  });

  test('command center opens from the search icon and closes with Escape', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open command center' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('profile menu opens and links to settings', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open profile menu' }).click();
    await page.getByRole('menuitem', { name: /settings/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  });

  test('unknown route inside the app falls back safely', async ({ page }) => {
    await page.goto('/engagements/does-not-exist');
    await settle(page);
    await expect(page.locator('main')).toBeVisible();
  });

  test('controls are not text-selectable, content is', async ({ page }) => {
    await page.goto('/clients');
    const btnSelect = await page.getByRole('button', { name: 'Add client' }).first().evaluate((el) => getComputedStyle(el).userSelect);
    expect(btnSelect).toBe('none');
    // Selection is opt-in (user decision): table cells and card details, not page chrome.
    await settle(page);
    const cellSelect = await page.locator('td').first().evaluate((el) => getComputedStyle(el).userSelect);
    expect(cellSelect).not.toBe('none');
  });

  test('cards share one inner padding', async ({ page }) => {
    await page.goto('/settings/security');
    await settle(page);
    const pads = await page.locator('main .surface').evaluateAll((els) =>
      els.filter((e) => e.closest('nav') === null && e.tagName !== 'HEADER').map((e) => getComputedStyle(e).paddingTop),
    );
    expect(pads.length).toBeGreaterThan(0);
    for (const p of pads) expect(['14px', '4px', '0px']).toContain(p);
  });
});

test.describe('Responsive layout', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('mobile: no horizontal overflow on main routes', async ({ page }) => {
    for (const path of ['/', '/clients', '/engagements', '/library', '/checklists', '/settings/account', '/engagements/new']) {
      await page.goto(path);
      await settle(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
    }
  });
});

test('the header fits at every width', async ({ page }) => {
  await page.goto('/clients');
  await settle(page);
  for (const width of [360, 640, 700, 768, 800, 900, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    const profile = page.getByRole('button', { name: 'Open profile menu' });
    await expect.poll(async () => { const b = (await profile.boundingBox())!; return b.x + b.width; }, { message: `profile button at ${width}px` }).toBeLessThanOrEqual(width);
  }
});
