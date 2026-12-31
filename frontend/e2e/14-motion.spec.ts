import type { Page } from '@playwright/test';
import { test, expect, settle, seedEngagement, uid } from './fixtures';

// Motion that carries meaning: page changes, upload progress, hover names, and
// the palettes and the ring-free look (user decision 2026-12-30).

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
async function wear(page: Page, scheme: 'light' | 'dark', palette = 'rose') {
  await page.evaluate(
    ([dark, p]) => {
      document.documentElement.classList.toggle('dark', dark as boolean);
      document.documentElement.dataset.palette = p as string;
    },
    [scheme === 'dark', palette],
  );
  await page.waitForTimeout(700); // colours ease to the new theme
}

for (const palette of ['rose', 'sage', 'cream', 'sky', 'ocean', 'stone', 'lagoon', 'mist', 'slate', 'mono']) for (const scheme of ['light', 'dark'] as const) {
  test(`${palette} ${scheme}: text is readable on every colour`, async ({ page, request }) => {
    const s = await seedEngagement(request, `Mono ${uid()}`, ['One', 'Two']);
    for (const path of ['/', '/clients', '/library', '/settings/security', `/engagements/${s.engagementId}?tab=findings&round=${s.roundId}`]) {
      await page.goto(path);
      await settle(page);
      await wear(page, scheme, palette);
      await page.waitForTimeout(900); // entries finished
      const bad = await page.evaluate(() => {
        const rgba = (v: string) => {
          const n = (v.match(/[\d.]+/g) ?? []).map(Number);
          // color-mix() reads back as color(srgb r g b), each from 0 to 1.
          return v.startsWith('color(') ? n.map((x, i) => (i < 3 ? x * 255 : x)) : n;
        };
        const lum = ([r, g, b]: number[]) => {
          const f = (x: number) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('body *')) {
          const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
          if (!text || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('[aria-hidden="true"], :disabled, [aria-disabled="true"], .sr-only')) continue;
          const c = getComputedStyle(el);
          const fg = rgba(c.color);
          // The fill behind the text: its ancestors' colours, laid over each other.
          const layers: number[][] = [];
          for (let p: HTMLElement | null = el; p; p = p.parentElement) {
            const b = rgba(getComputedStyle(p).backgroundColor);
            const a = b[3] ?? 1;
            if (a) layers.push([b[0], b[1], b[2], a]);
            // A selected tab or toggle has no fill: the pill gliding behind it does.
            const pill = p.matches('[data-state="active"], [data-state="on"]') && p.parentElement?.querySelector(':scope > [data-slide]:not([data-slide="line"])');
            if (pill) {
              layers.push([...rgba(getComputedStyle(pill).backgroundColor).slice(0, 3), 1]);
              break;
            }
            if (a === 1) break;
          }
          let bg = [255, 255, 255];
          for (const [r, g, b, a] of layers.reverse()) bg = [r, g, b].map((x, i) => x * a + bg[i] * (1 - a));
          const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
          const ratio = (hi + 0.05) / (lo + 0.05);
          if (ratio < 4.5) out.push(`${ratio.toFixed(1)}:1 "${el.textContent!.trim().slice(0, 30)}"`);
        }
        return out;
      });
      expect.soft(bad, `${scheme} ${path}`).toEqual([]);
    }
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme}: nothing has a ring, borders are the one light tone, and cards stay still on hover`, async ({ page }) => {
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
    await expect.soft(card).toHaveCSS('background-color', scheme === 'dark' ? 'rgb(28, 33, 44)' : 'rgb(255, 255, 255)');
    const tile = page.locator('main .tile').first();
    await tile.hover();
    await expect.soft(tile).toHaveCSS('background-color', scheme === 'dark' ? 'rgb(36, 42, 55)' : 'rgb(237, 243, 246)');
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

test('the palette picked in Settings is used at once and kept after a reload', async ({ page }) => {
  await page.goto('/settings/account');
  await settle(page);
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-palette', 'rose');
  await page.getByRole('radio', { name: 'Navy, Teal and Cream' }).click();
  await expect(root).toHaveAttribute('data-palette', 'cream');
  await expect(page.locator('header').first()).toHaveCSS('background-color', 'rgb(22, 15, 41)');
  await expect(page.locator('header img[src$="logo-light.svg"]')).toBeVisible();
  await page.reload();
  await expect(root).toHaveAttribute('data-palette', 'cream');
});
