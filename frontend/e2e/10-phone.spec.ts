import type { Page } from '@playwright/test';
import { test, expect, settle, seedEngagement, uid } from './fixtures';

// Every screen at phone size: nothing scrolls sideways or sticks out, and
// dialogs and sheets fit.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/** Visible elements past the right or left edge, leaving out those inside a scrolling or clipping box. */
const sticksOut = (page: Page) =>
  page.evaluate(() => {
    const clipped = (e: Element) => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true;
      return false;
    };
    return [...document.querySelectorAll('body *')]
      .filter((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.height > 0 && (b.right > innerWidth + 1 || b.left < -1) && e.checkVisibility() && !clipped(e);
      })
      .slice(0, 3)
      .map((e) => `${e.tagName} ${(e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 40)}`);
  });

async function fits(page: Page, what: string) {
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${what} scrolls sideways`).toBeLessThanOrEqual(0);
  expect.soft(await sticksOut(page), `${what}: past the edge`).toEqual([]);
}

test.describe('Phone', () => {
  const name = `Phone ${uid()}`;
  let s: Awaited<ReturnType<typeof seedEngagement>>;

  test.beforeAll(async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL, storageState: 'e2e/.auth/user.json' });
    s = await seedEngagement(request, name, ['A finding with a rather long title that needs several lines on a phone', 'Second finding']);
    await request.dispose();
  });

  test('the main menu is reachable', async ({ page }) => {
    await page.goto('/');
    for (const [label, path] of [['Clients', '/clients'], ['Library', '/library'], ['Checklists', '/checklists'], ['Dashboard', '/']] as const) {
      await page.getByRole('navigation').getByRole('link', { name: label, exact: true }).first().click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    }
  });

  test('top-level and settings screens fit', async ({ page }) => {
    test.setTimeout(90_000);
    const paths = ['/', '/clients', `/clients/${s.clientId}`, '/engagements', '/engagements/new', '/library', '/library?template=new', '/checklists', '/checklists?id=new', '/search?q=finding', '/nope', '/terms'];
    for (const x of ['glossary', 'references', 'account', 'security', 'apiTokens', 'people', 'templates', 'reportText', 'backup', 'audit']) paths.push(`/settings/${x}`);
    for (const path of paths) {
      await page.goto(path);
      // The gallery loads its previews as they scroll into view, so its network never goes idle.
      if (path === '/settings/templates') await expect(page.getByText('SwiftAnt Security Report').first()).toBeVisible();
      else await settle(page);
      await fits(page, path);
    }
  });

  test('engagement tabs fit and are reachable from the list', async ({ page }) => {
    test.setTimeout(90_000);
    for (const tab of ['overview', 'workspace', 'scope', 'enumeration', 'coverage', 'findings', 'narrative', 'roadmap', 'matrix', 'compare', 'preview']) {
      await page.goto(`/engagements/${s.engagementId}?tab=${tab}&round=${s.roundId}`);
      await settle(page);
      await fits(page, tab);
    }
    await page.goto(`/engagements/${s.engagementId}?tab=overview&round=${s.roundId}`);
    await page.getByRole('button', { name: 'Engagement sections' }).click();
    await page.getByRole('option', { name: 'Findings' }).click();
    await expect(page).toHaveURL(/tab=findings/);
    // Rows are blocks: each cell names its column.
    await expect(page.locator('td[data-label="CVSS"]').first()).toBeVisible();
  });

  test('finding editor tabs fit', async ({ page }) => {
    await page.goto(`/engagements/${s.engagementId}/rounds/${s.roundId}/findings/${s.findings[0].id}`);
    for (const tab of [/^Details/, /^Steps/, /^Evidence/, /^Remediation/]) {
      await page.getByRole('tab', { name: tab }).click();
      await settle(page);
      await fits(page, `finding ${tab}`);
    }
  });

  // A path, or the engagement tab it is on, and the button that opens the dialog, sheet or menu.
  const LAYERS: { path?: string; tab?: string; button: string | RegExp }[] = [
    { path: '/clients', button: 'Add client' },
    { path: '/settings/glossary', button: 'Add' },
    { path: '/settings/security', button: /two-factor/i },
    { path: '/settings/security', button: 'Change password' },
    { path: '/settings/security', button: 'Delete account' },
    { path: '/settings/apiTokens', button: 'Create token' },
    { path: '/settings/apiTokens', button: 'Connect Claude' },
    { path: '/', button: 'Open command center' },
    { path: '/', button: 'Open profile menu' },
    { tab: 'findings', button: 'Add finding' },
    { tab: 'findings', button: 'From library' },
    { tab: 'findings', button: 'Import from scanner' },
    { tab: 'coverage', button: 'Import CSV' },
    { tab: 'coverage', button: 'Apply checklist' },
    { tab: 'narrative', button: 'Insert a count' },
    { tab: 'overview', button: 'Delete engagement' },
  ];
  LAYERS.forEach(({ path, tab, button }, n) => {
    test(`${path ?? tab}: “${button}” opens inside the screen`, async ({ page }) => {
      await page.goto(path ?? `/engagements/${s.engagementId}?tab=${tab}&round=${s.roundId}`);
      await settle(page);
      await page.getByRole('button', { name: button, exact: true }).first().click();
      const layer = page.getByRole('dialog').or(page.getByRole('alertdialog')).or(page.getByRole('menu')).first();
      await expect(layer).toBeVisible();
      await page.waitForTimeout(500); // the opening motion
      const b = (await layer.boundingBox())!;
      expect.soft(b.x, 'left').toBeGreaterThanOrEqual(0);
      expect.soft(b.x + b.width, 'right').toBeLessThanOrEqual(391);
      expect.soft(b.y, 'top').toBeGreaterThanOrEqual(0);
      expect.soft(b.y + b.height, 'bottom').toBeLessThanOrEqual(845);
      expect.soft(await layer.evaluate((e) => e.scrollWidth - e.clientWidth), 'scrolls sideways').toBeLessThanOrEqual(0);
      if (process.env.PHONE_SHOTS) await page.screenshot({ path: `${process.env.PHONE_SHOTS}/${n}.png` });
    });
  });
});
