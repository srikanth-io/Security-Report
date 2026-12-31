import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { screens, serve } from './mock-api';

// On every screen: no text can be selected outside a field, and no scrollbar is
// drawn over something it does not scroll (user decisions 2026-12-31). The API
// is mocked: `playwright test 18-scroll-select --no-deps`.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const problems = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const all = [...document.querySelectorAll<HTMLElement>('body *')].filter(shown);
    const text = all.filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));

    for (const el of text) {
      if (el.closest('input, textarea, select, [contenteditable="true"]')) continue;
      if (getComputedStyle(el).userSelect !== 'none') out.push(`selectable: "${el.textContent!.trim().slice(0, 30)}"`);
    }
    getSelection()!.selectAllChildren(document.body);
    if (getSelection()!.toString().trim()) out.push(`select all takes: "${getSelection()!.toString().trim().slice(0, 40)}"`);
    getSelection()!.removeAllRanges();

    for (const box of all) {
      const c = getComputedStyle(box);
      const r = box.getBoundingClientRect();
      const px = (v: string) => parseFloat(v) || 0;
      const w = box.offsetWidth - box.clientWidth - px(c.borderLeftWidth) - px(c.borderRightWidth);
      const h = box.offsetHeight - box.clientHeight - px(c.borderTopWidth) - px(c.borderBottomWidth);
      const bars: DOMRect[] = [];
      if (/auto|scroll/.test(c.overflowY) && w > 1) bars.push(new DOMRect(r.right - px(c.borderRightWidth) - w, r.top, w, r.height));
      if (/auto|scroll/.test(c.overflowX) && h > 1) bars.push(new DOMRect(r.left, r.bottom - px(c.borderBottomWidth) - h, r.width, h));
      for (const b of bars) {
        const hit = all.find((el) => {
          if (el.contains(box) || box.contains(el) || !(text.includes(el) || el.classList.contains('surface'))) return false;
          const e = el.getBoundingClientRect();
          return e.left < b.right - 1 && e.right > b.left + 1 && e.top < b.bottom - 1 && e.bottom > b.top + 1;
        });
        if (hit) out.push(`scrollbar of .${box.className.toString().slice(0, 40)} over "${hit.textContent!.trim().slice(0, 30)}"`);
      }
    }
    return out;
  });

// A short window makes long areas scroll; a phone has its own layout.
for (const [name, width, height] of [['short desktop', 1520, 560], ['small tablet', 700, 500], ['phone', 390, 700]] as const) {
  test(`${name}: no scrollbar over content and no selectable text on any screen`, async ({ context }) => {
    test.setTimeout(180_000);
    const jobs = screens();
    await Promise.all(
      [0, 1, 2, 3].map(async () => {
        const page = await context.newPage();
        await page.setViewportSize({ width, height });
        for (let job = jobs.shift(); job; job = jobs.shift()) {
          await page.unrouteAll();
          await serve(page, 'authed', job[0]);
          await page.goto(job[2]);
          await page.waitForLoadState('networkidle');
          expect.soft(await problems(page), `${name}: ${job[1]} (${job[0]})`).toEqual([]);
        }
      }),
    );
  });
}

test('sign-in screens: no scrollbar over content and no selectable text', async ({ page }) => {
  await serve(page, 'anon');
  for (const [w, h] of [[1440, 560], [390, 700]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const url of ['/login', '/signup', '/forgot-password', '/terms', '/privacy', '/join']) {
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      expect.soft(await problems(page), `${url} at ${w}px`).toEqual([]);
    }
  }
});
