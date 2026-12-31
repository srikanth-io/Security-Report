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

// Opening a dropdown, menu or calendar opens it below its field; the page only
// moves when it must, to make that room, and closing it never moves the page.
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
        // Rows per page may open upwards, and has a test of its own.
        const triggers = page.locator('main button[aria-haspopup]:visible:not(:disabled):not([aria-label="Rows per page"])');
        const n = Math.min(await triggers.count(), 6);
        for (let i = 0; i < n; i++) {
          const trigger = triggers.nth(i);
          await trigger.evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await page.waitForTimeout(150);
          // Hover first: an icon trigger opens its name inline and may move its
          // neighbours (by design); what is measured is the opening of the layer.
          const hb = (await trigger.boundingBox())!;
          await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
          await page.waitForTimeout(450);
          // Where the button is on screen, and the scroll position for the message.
          const at = () => trigger.evaluate((el) => ({ top: el.getBoundingClientRect().top, y: window.scrollY, height: document.documentElement.scrollHeight }));
          const before = await at();
          await press(page, trigger);
          const layer = page.locator('[data-floating-list], [role="menu"]').first();
          await expect(layer).toBeVisible();
          await page.waitForTimeout(250); // the opening motion
          const open = await at();
          // Every layer opens below its trigger (user decision 2026-12-23). The page
          // moves only to make room for that: never when the layer already fits.
          const tb = (await trigger.boundingBox())!;
          const lb = (await layer.boundingBox())!;
          expect(lb.y, `${path} #${i} below`).toBeGreaterThanOrEqual(tb.y + tb.height - 1);
          if (open.y !== before.y) expect(700 - (before.top + tb.height), `${path} #${i} scrolled without need`).toBeLessThan(lb.height + 18);
          else stayed(before, open, `${path} #${i} opened`);
          opened += 1;
          await page.keyboard.press('Escape');
          await expect(layer).toBeHidden();
          stayed(open, await at(), `${path} #${i} closed`);
        }
      }
      expect(opened).toBeGreaterThan(10);
    });

    test('rows per page: every size is on screen at the end of the page', async ({ page }) => {
      await page.goto('/settings/audit');
      await settle(page);
      const size = page.getByRole('combobox', { name: 'Rows per page' }).or(page.getByRole('button', { name: 'Rows per page' }));
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await press(page, size);
      await page.waitForTimeout(600); // the opening motion
      for (const n of ['10', '20', '50', '100']) await expect(page.getByRole('option', { name: n, exact: true })).toBeInViewport({ ratio: 1 });
      await page.getByRole('option', { name: '20', exact: true }).click();
      await expect(size).toHaveText('20');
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
