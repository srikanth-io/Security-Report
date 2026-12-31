import type { Page } from '@playwright/test';
import { test, expect, settle, seedEngagement, uid } from './fixtures';

// Every control that shows only an icon says what it does on hover: its
// name opens beside the icon, over the content (components/ui/reveal-text.tsx),
// and its neighbours stay where they are. No tooltips.

/** Marks the visible links and buttons with no readable text, and gives their names. */
const iconOnly = (page: Page, scope: string) =>
  page.evaluate((root) => {
    const readable = (el: Element): boolean =>
      [...el.childNodes].some((n) => {
        if (n.nodeType === Node.TEXT_NODE) return !!n.textContent?.trim();
        if (!(n instanceof HTMLElement)) return false;
        const b = n.getBoundingClientRect();
        return b.width > 1 && b.height > 1 && getComputedStyle(n).display !== 'none' && readable(n);
      });
    document.querySelectorAll('[data-icon-only]').forEach((e) => e.removeAttribute('data-icon-only'));
    return [...document.querySelectorAll(`${root} :is(button, a[href], [role="button"])`)]
      .filter((e) => {
        const b = e.getBoundingClientRect();
        // Not the logo (the link to /): it is a picture of its own words.
        return b.width > 0 && b.height > 0 && e.checkVisibility({ visibilityProperty: true }) && !readable(e) && e.getAttribute('href') !== '/' && !e.matches(':disabled, [aria-disabled="true"]') && !['switch', 'checkbox', 'radio', 'slider'].includes(e.getAttribute('role') ?? '');
      })
      .map((e, i) => {
        e.setAttribute('data-icon-only', String(i));
        return e.getAttribute('aria-label') ?? e.outerHTML.slice(0, 90);
      });
  }, scope);

async function everyIconSpeaks(page: Page, where: string, scope = 'body') {
  const names = await iconOnly(page, scope);
  const silent: string[] = [];
  for (let i = 0; i < names.length; i++) {
    const el = page.locator(`[data-icon-only="${i}"]`);
    if (!(await el.count())) continue; // redrawn meanwhile
    let ok = false;
    // A second try, for a control that was still moving into place.
    for (let attempt = 0; attempt < 2 && !ok; attempt++) {
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      const b = await el.boundingBox();
      if (!b) break;
      await page.mouse.move(2, 2);
      await page.mouse.move(b.x + b.width / 2 - 2, b.y + b.height / 2);
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      const text = el.locator('[data-reveal-text]').first();
      // Open = the text has room both ways (beside the icon, or under a picture).
      ok = (await text.count())
        ? await expect
            .poll(() => text.evaluate((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }), { timeout: 1500 })
            .toBeGreaterThan(8)
            .then(() => true, () => false)
        : false;
    }
    if (!ok) silent.push(names[i]);
  }
  await page.mouse.move(2, 2);
  // Let the last opened text close (300ms), so a later count sees icons alone.
  await page.waitForTimeout(450);
  expect.soft(silent, `${where}: no hover text`).toEqual([]);
  return names.length;
}

test.describe('Hover text on icon buttons', () => {
  test.describe.configure({ timeout: 120_000 });
  let s: Awaited<ReturnType<typeof seedEngagement>>;
  test.beforeAll(async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL, storageState: 'e2e/.auth/user.json' });
    s = await seedEngagement(request, `Hover ${uid()}`, ['One', 'Two']);
    await request.dispose();
  });

  test('main and settings screens', async ({ page }) => {
    let n = 0;
    for (const path of ['/', '/clients', `/clients/${s.clientId}`, '/engagements/new', '/library', '/library?template=new', '/checklists', '/checklists?id=new', ...['glossary', 'references', 'account', 'security', 'people', 'templates', 'reportText', 'backup', 'audit'].map((x) => `/settings/${x}`)]) {
      await page.goto(path);
      if (path === '/settings/templates') await expect(page.getByText('SwiftAnt Security Report').first()).toBeVisible();
      else await settle(page);
      n += await everyIconSpeaks(page, path, 'main');
    }
    expect(n).toBeGreaterThan(20);
  });

  test('engagement screens and the finding editor', async ({ page }) => {
    let n = 0;
    for (const tab of ['overview', 'workspace', 'scope', 'enumeration', 'coverage', 'findings', 'narrative', 'roadmap', 'matrix', 'compare', 'preview']) {
      await page.goto(`/engagements/${s.engagementId}?tab=${tab}&round=${s.roundId}`);
      await settle(page);
      n += await everyIconSpeaks(page, tab, 'main');
    }
    await page.goto(`/engagements/${s.engagementId}?tab=findings&round=${s.roundId}`);
    await settle(page);
    await page.getByText('One', { exact: true }).first().click();
    await page.waitForURL(/findings\//);
    await settle(page);
    n += await everyIconSpeaks(page, 'finding editor', 'main');
    expect(n).toBeGreaterThan(15);
  });

  test('header, dialogs and the search field', async ({ page }) => {
    await page.goto('/clients');
    await settle(page);
    expect(await everyIconSpeaks(page, 'header', 'header')).toBeGreaterThan(1);
    await page.setViewportSize({ width: 700, height: 900 }); // tablet: the menu is icons only
    // Clients, Library, Checklists, search and theme (Dashboard is the link to /, the avatar shows initials).
    expect(await everyIconSpeaks(page, 'tablet header', 'header')).toBeGreaterThanOrEqual(5);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('searchbox').first().fill('x');
    await everyIconSpeaks(page, 'search field', 'main');
    await page.getByRole('searchbox').first().fill('');
    await page.getByRole('button', { name: 'Add client' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForTimeout(400);
    expect(await everyIconSpeaks(page, 'dialog', '[role="dialog"]')).toBeGreaterThan(1);
  });

  test('the whole name is clickable, and closes once clicked', async ({ page }) => {
    await page.goto('/clients');
    await settle(page);
    const add = page.getByRole('button', { name: 'Add client' }).first();
    const b = (await add.boundingBox())!;
    await page.mouse.move(b.x + 4, b.y + 4);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    const face = add.locator('[data-rv-pill="face"]');
    await expect.poll(() => face.evaluate((e) => e.getBoundingClientRect().width)).toBeGreaterThan(b.width + 40);
    await page.waitForTimeout(450);
    const f = (await face.boundingBox())!;
    // Along the name, away from the icon's own box.
    for (const x of [f.x + 6, f.x + f.width / 3]) {
      await page.mouse.move(x, b.y + b.height / 2);
      await page.waitForTimeout(80);
      await expect(add).toHaveAttribute('data-rv-open', '');
    }
    expect(f.x + 6).toBeLessThan(b.x);
    await page.mouse.click(f.x + 6, b.y + b.height / 2);
    await expect(page.getByRole('dialog')).toBeVisible();
    // The dialog hides the page from roles, so not through `add`.
    await expect(page.locator('main [data-rv-open]')).toHaveCount(0);
  });

  test('a disabled button stays a plain icon', async ({ page }) => {
    await page.goto(`/engagements/${s.engagementId}?tab=enumeration&round=${s.roundId}`);
    await settle(page);
    const off = page.locator('main button[data-reveal]:disabled').first();
    const b = (await off.boundingBox())!;
    await page.mouse.move(b.x + 4, b.y + 4);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(500);
    expect(await off.locator('[data-rv-track]').first().evaluate((e) => e.getBoundingClientRect().width)).toBeLessThan(1);
  });

  test('the text opens over the content, and its neighbour stays put', async ({ page }) => {
    await page.goto('/clients');
    await settle(page);
    const theme = page.getByRole('button', { name: 'Switch theme' });
    const search = page.getByRole('button', { name: 'Open command center' });
    const before = (await search.boundingBox())!;
    const b = (await theme.boundingBox())!;
    await page.mouse.move(b.x + 4, b.y + 4);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    const text = theme.locator('[data-rv-pill="face"] [data-rv-box]');
    await expect.poll(() => text.evaluate((e) => e.parentElement!.getBoundingClientRect().width)).toBeGreaterThan(20);
    await expect(page.locator('[role="tooltip"]')).toHaveCount(0);
    // It opens over the content (user decision 2026-12-28): the neighbour does not move.
    expect((await search.boundingBox())!.x).toBe(before.x);
    await page.mouse.move(2, 400);
    await expect.poll(() => text.evaluate((e) => e.parentElement!.getBoundingClientRect().width)).toBeLessThan(1);
  });
});
