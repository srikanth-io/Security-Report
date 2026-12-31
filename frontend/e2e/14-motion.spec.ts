import type { Page } from '@playwright/test';
import { test, expect, settle, seedEngagement, uid } from './fixtures';
import { serve } from './mock-api';

// Motion that carries meaning: page changes, upload progress, hover names, and
// the ring-free look (user decision 2026-12-30).

test('changing page crossfades, and the new page is ready at once', async ({ page }) => {
  await page.goto('/clients');
  await settle(page);
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    const tick = () => {
      for (const a of document.getAnimations()) {
        const p = (a.effect as KeyframeEffect | null)?.pseudoElement;
        if (p && !seen.includes(p)) seen.push(p);
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: /library/i })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/m-page-switching/);
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen).toEqual(expect.arrayContaining(['::view-transition-old(page)', '::view-transition-new(page)']));
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: /clients/i })).toBeVisible();
});

test('an upload shows its progress, then its result, in one toast', async ({ page, request }) => {
  const s = await seedEngagement(request, `Upload ${uid()}`, ['One']);
  await page.goto(`/engagements/${s.engagementId}/rounds/${s.roundId}/findings/${s.findings[0].id}?tab=evidence`);
  await settle(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: -1, uploadThroughput: 700_000 });
  await page.getByRole('tab', { name: /evidence/i }).click();
  await page.getByLabel('Choose a file to upload').first().setInputFiles({ name: 'log.txt', mimeType: 'text/plain', buffer: Buffer.from('request line\n'.repeat(120_000)) });
  const toast = page.locator('[data-upload]');
  const bar = toast.getByRole('progressbar');
  await expect(bar).toBeVisible();
  const read = async () => Number(await bar.getAttribute('aria-valuenow'));
  await expect.poll(read, { intervals: [60] }).toBeGreaterThan(5);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/upload.png` });
  await expect(toast).toHaveAttribute('data-upload', 'done', { timeout: 20_000 });
  await expect(toast).toHaveCount(1);
});

test('keyboard focus is shown without a ring', async ({ page }) => {
  await page.goto('/clients');
  await settle(page);
  const add = page.getByRole('button', { name: 'Add client' }).first();
  await page.keyboard.press('Tab');
  await add.focus();
  const look = await add.evaluate((e) => {
    const c = getComputedStyle(e);
    return { outline: c.outlineStyle, shadow: c.boxShadow, fill: c.backgroundImage };
  });
  expect(look.outline).toBe('none');
  // A soft shadow is fine; a hard zero-blur edge would be a ring.
  expect(look.shadow).not.toMatch(/\b0px 0px 0px [1-9]\d*px/);
  expect(look.fill).toContain('gradient');
});

// Set on the page, not with the switch: that saves the theme on the account,
// which other tests share.
async function wear(page: Page, scheme: 'light' | 'dark') {
  await page.evaluate((dark) => document.documentElement.classList.toggle('dark', dark), scheme === 'dark');
  await page.waitForTimeout(700); // colours ease to the new theme
}

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme}: nothing has a ring, borders are the one light tone, and cards stay still on hover`, async ({ page }) => {
    await serve(page, 'authed', 'full');
    for (const path of ['/', '/clients', '/library', '/settings/account']) {
      await page.goto(path);
      await settle(page);
      await wear(page, scheme);
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('main button:not([role="checkbox"]):not([role="radio"]):not(.bg-field):not([aria-current]), main .tile, main .surface')].flatMap((e) => {
          const c = getComputedStyle(e);
          const bd = `rgb(${c.getPropertyValue('--bd').trim().split(/\s+/).join(', ')})`;
          const edge = (['Top', 'Right', 'Bottom', 'Left'] as const).some((s) => parseFloat(c[`border${s}Width`]) > 0 && !/, 0\)$/.test(c[`border${s}Color`]) && c[`border${s}Color`] !== bd);
          const ring = /\b0px 0px 0px [1-9]\d*px/.test(c.boxShadow);
          return edge || ring ? [`${e.tagName} ${e.className.slice(0, 80)}`] : [];
        }),
      );
      expect.soft(bad, path).toEqual([]);
    }
    await page.goto('/');
    await settle(page);
    await wear(page, scheme);
    // No shadow at rest anywhere; the card under the pointer gets one.
    const shadows = await page.evaluate(() => {
      const drop = (v: string) => v !== 'none' && v.split(/,(?![^(]*\))/).some((p) => !p.includes('inset') && !/rgba\(0, 0, 0, 0\)/.test(p));
      return [...document.querySelectorAll('body *')].filter((e) => !e.matches(':hover') && drop(getComputedStyle(e).boxShadow)).map((e) => `${e.tagName} ${e.className}`.slice(0, 90));
    });
    expect.soft(shadows).toEqual([]);
    const card = page.locator('main div.surface:not(.security-map):not(.stat-tile)').first();
    await card.hover();
    await expect.soft(card).toHaveCSS('box-shadow', /8px/);
    // The card keeps its fill; a tile in it turns off-white.
    await expect.soft(card).toHaveCSS('background-color', scheme === 'dark' ? 'rgb(26, 29, 23)' : 'rgb(255, 254, 252)');
    const tile = page.locator('main .tile').first();
    await tile.hover();
    await expect.soft(tile).toHaveCSS('background-color', scheme === 'dark' ? 'rgb(33, 37, 29)' : 'rgb(249, 245, 238)');
    // Nor does navigation: header, breadcrumb, tab lists.
    await page.goto('/settings/account');
    await settle(page);
    await wear(page, scheme);
    for (const sel of ['nav.surface']) {
      const el = page.locator(sel).first();
      await el.hover();
      await page.waitForTimeout(500);
      expect.soft(await el.evaluate((e) => getComputedStyle(e).boxShadow), sel).not.toMatch(/[1-9]\d*px/);
    }
    // Whatever answers a hover gets a small one: a tab, a link button, an icon button's opened name.
    const tab = page.locator('[role=tab][data-state=inactive]').first();
    await tab.hover();
    await expect.soft(tab).toHaveCSS('box-shadow', /4px/);
    await page.locator('header button').first().hover();
    await page.waitForTimeout(500);
    expect.soft(await page.locator('header button').first().locator('[data-rv-pill=base]').evaluate((e) => getComputedStyle(e, '::after').boxShadow)).toMatch(/4px/);
    await page.goto('/');
    await settle(page);
    for (const sel of ['main .surface', 'main .m-lift', 'main button[data-reveal]']) {
      const el = page.locator(sel).first();
      if (!(await el.count())) continue;
      await el.hover();
      await page.waitForTimeout(400);
      expect(await el.evaluate((e) => getComputedStyle(e).transform), sel).toBe('none');
    }
  });
}
