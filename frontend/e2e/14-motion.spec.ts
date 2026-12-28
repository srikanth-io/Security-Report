import { test, expect, settle, seedEngagement, uid } from './fixtures';

// Motion that carries meaning: page changes, upload progress, hover names, and
// the monochrome, ring-free look (user decisions 2026-12-28).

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
  expect(look.shadow).toMatch(/none|rgba\(0, 0, 0, 0\)/);
  expect(look.fill).toContain('gradient');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme}: text is readable and everything is grey`, async ({ page, request }) => {
    const s = await seedEngagement(request, `Mono ${uid()}`, ['One', 'Two']);
    await page.goto('/');
    await settle(page);
    if ((await page.evaluate(() => document.documentElement.classList.contains('dark'))) !== (scheme === 'dark')) {
      await page.getByRole('button', { name: 'Switch theme' }).click();
      await page.waitForTimeout(1200);
    }
    for (const path of ['/', '/clients', '/library', '/settings/security', `/engagements/${s.engagementId}?tab=findings&round=${s.roundId}`]) {
      await page.goto(path);
      await settle(page);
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
          if (Math.max(...fg.slice(0, 3)) - Math.min(...fg.slice(0, 3)) > 3) out.push(`colour ${c.color}: ${el.textContent!.slice(0, 30)}`);
          // The fill behind the text: its ancestors' colours, laid over each other.
          const layers: number[][] = [];
          for (let p: HTMLElement | null = el; p; p = p.parentElement) {
            const b = rgba(getComputedStyle(p).backgroundColor);
            const a = b[3] ?? 1;
            if (a) layers.push([b[0], b[1], b[2], a]);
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
