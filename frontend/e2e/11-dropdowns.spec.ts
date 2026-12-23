import type { Locator, Page } from '@playwright/test';
import { test, expect, settle, seedEngagement, uid } from './fixtures';

// A plain mouse click: locator.click() scrolls the page itself when it retries.
const press = async (page: Page, target: Locator) => {
  const b = (await target.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
};

type Place = { top: number; y: number; height: number };
const stayed = (a: Place, b: Place, what: string) =>
  expect(Math.abs(a.top - b.top), `${what}: ${JSON.stringify(a)} to ${JSON.stringify(b)}`).toBeLessThanOrEqual(1); // sub-pixel rounding

// Opening a dropdown, menu or calendar, and picking an option, never moves the page.
for (const [device, viewport] of [['desktop', { width: 1440, height: 700 }], ['phone', { width: 390, height: 700 }]] as const) {
  test.describe(`Dropdowns on ${device}`, () => {
    test.use({ viewport });
    test.describe.configure({ timeout: 90_000 });
    let s: Awaited<ReturnType<typeof seedEngagement>>;
    test.beforeAll(async ({ playwright, baseURL }) => {
      const request = await playwright.request.newContext({ baseURL, storageState: 'e2e/.auth/user.json' });
      s = await seedEngagement(request, `Drop ${uid()}`, ['One', 'Two', 'Three']);
      await request.dispose();
    });

    test('the page stays where it is', async ({ page }) => {
      const tab = (t: string) => `/engagements/${s.engagementId}?tab=${t}&round=${s.roundId}`;
      let opened = 0;
      for (const path of ['/', '/library?template=new', '/engagements/new', '/settings/account', tab('overview'), tab('findings'), tab('roadmap'), tab('narrative')]) {
        await page.goto(path);
        // Long enough to scroll, so a jump shows.
        await page.addStyleTag({ content: 'body { padding: 0 0 1200px; }' });
        await settle(page);
        const triggers = page.locator('main button[aria-haspopup]:visible:not(:disabled)');
        const n = Math.min(await triggers.count(), 6);
        for (let i = 0; i < n; i++) {
          const trigger = triggers.nth(i);
          await trigger.evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.waitForTimeout(150);
          // Where the button is on screen, and the scroll position for the message.
          const at = () => trigger.evaluate((el) => ({ top: el.getBoundingClientRect().top, y: window.scrollY, height: document.documentElement.scrollHeight }));
          const before = await at();
          await press(page, trigger);
          const layer = page.locator('[data-floating-list], [role="menu"]').first();
          await expect(layer).toBeVisible();
          stayed(before, await at(), `${path} #${i} opened`);
          opened += 1;
          await page.keyboard.press('Escape');
          await expect(layer).toBeHidden();
          stayed(before, await at(), `${path} #${i} closed`);
        }
      }
      expect(opened).toBeGreaterThan(10);
    });

    test('a long list shows the chosen option and scrolls on its own', async ({ page }) => {
      await page.goto('/library?template=new');
      await settle(page);
      const owasp = page.locator('#tpl-owasp');
      await owasp.click();
      await page.keyboard.press('ArrowUp'); // from the first option round to the last
      await page.keyboard.press('Enter');
      await expect(owasp).toHaveText(/A10:2025/);
      await owasp.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const before = await page.evaluate(() => window.scrollY);
      await press(page, owasp);
      await expect(page.getByRole('option', { selected: true })).toBeInViewport({ ratio: 1 });
      const list = page.getByRole('listbox');
      await page.waitForTimeout(300); // the opening motion
      const box = (await list.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -600);
      await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
      expect(await page.evaluate(() => window.scrollY)).toBe(before);
    });
  });
}
