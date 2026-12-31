import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { DRAWINGS } from '../src/components/art/drawings';
import { test, expect } from './fixtures';
import { ID, screens, serve } from './mock-api';

// One palette, readable everywhere; and no illustration, background or 3D scene
// is shown on two screens (user decision 2026-12-31). The API is mocked, so this
// needs only the web server: playwright test 16-art --no-deps

test.use({ storageState: { cookies: [], origins: [] } });

/** The art on the page: its name, and its shapes, so a copy under another name is found too. */
const artOn = (page: Page) =>
  page.evaluate(() => [
    ...[...document.querySelectorAll('[data-art]')].map((e) => ({ name: e.getAttribute('data-art')!, shape: [...e.querySelectorAll('path, rect, circle, ellipse')].map((p) => p.getAttribute('d') ?? [...p.attributes].filter((a) => /^(x|y|cx|cy|r|rx|ry|width|height)$/.test(a.name)).map((a) => a.value).join()).join('|') })),
    ...[...document.querySelectorAll('[data-scene]')].map((e) => ({ name: `scene:${e.getAttribute('data-scene')}`, shape: `scene:${e.getAttribute('data-scene')}` })),
  ]);

/** Every text is at least 4.5:1 on the colour behind it. */
async function readable(page: Page, where: string) {
  await page.waitForTimeout(500); // entries finished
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
  expect.soft(bad, where).toEqual([]);
}

async function visit(page: Page, seen: Map<string, string>, screen: string, url: string, shot: string) {
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(process.env.SHOTS ? 1800 : 150);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${shot}.png` });
  const art = await artOn(page);
  for (const { name, shape } of art) {
    for (const key of [name, shape]) {
      expect.soft(seen.get(key) ?? screen, `${name} is only on one screen`).toBe(screen);
      seen.set(key, screen);
    }
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme}: every signed-in screen has no repeated art, and its text is readable`, async ({ context }) => {
    test.setTimeout(180_000);
    const seen = new Map<string, string>();
    const jobs = screens();
    // Four tabs side by side; each takes the next screen.
    await Promise.all(
      [0, 1, 2, 3].map(async () => {
        const page = await context.newPage();
        page.on('pageerror', (e) => expect.soft(e.message, page.url()).toBe(''));
        await page.addInitScript((s) => localStorage.setItem('security-report-theme', s), scheme);
        for (let job = jobs.shift(); job; job = jobs.shift()) {
          await page.unrouteAll();
          await serve(page, 'authed', job[0]);
          await visit(page, seen, job[1], job[2], `${scheme}-${job[0]}-${job[1].replace(/\W+/g, '-')}`);
          await readable(page, `${scheme} ${job[0]} ${job[1]}`);
        }
      }),
    );
    expect([...seen.keys()].filter((k) => k.startsWith('scene:')).sort()).toEqual(['scene:cell', 'scene:garden', 'scene:globe']);
  });
}

test('every sign-in screen has its own illustration', async ({ page }) => {
  const seen = new Map<string, string>();
  await serve(page, 'anon');
  for (const [screen, url] of [['sign in', '/login'], ['sign up', '/signup'], ['forgot', '/forgot-password'], ['terms', '/terms'], ['privacy', '/privacy'], ['join', '/join']] as const) {
    await visit(page, seen, screen, url, `auth-${screen.replace(' ', '-')}`);
    await readable(page, screen);
  }
  await page.unrouteAll();
  await serve(page, 'first-run');
  await visit(page, seen, 'first run', '/', 'auth-first-run');
  expect(seen.has('scene:slabs')).toBe(true);
});

test('a scene turns to the row being pointed at, can be dragged, and opens what is clicked', async ({ page }) => {
  await serve(page, 'authed', 'full');
  for (const [url, scene] of [['/', 'globe'], ['/clients/cl-0', 'garden'], [`/engagements/${ID}?tab=overview`, 'cell']] as const) {
    await page.goto(url);
    const canvas = page.locator(`[data-scene="${scene}"]`);
    await expect(canvas).toHaveCSS('opacity', '1');
    const row = page.locator('.security-map li a').first();
    await row.hover();
    const label = page.locator('.scene-label');
    await expect(label).toHaveAttribute('data-on', '');
    await expect(row).toContainText((await label.locator('div').first().textContent())!);
    await page.waitForTimeout(1500); // turned to the front
    // The label sits just above its item; click there.
    const box = (await label.boundingBox())!;
    const view = (await canvas.boundingBox())!;
    await page.mouse.move(view.x + 30, view.y + 30);
    await page.mouse.down();
    await page.mouse.move(view.x + 60, view.y + 30, { steps: 4 });
    await expect(canvas).toHaveCSS('cursor', 'grabbing');
    await page.mouse.up();
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(url); // a drag opens nothing
    await row.hover();
    await page.waitForTimeout(1500);
    let opened = false;
    for (let dy = 6; dy < 60 && !opened; dy += 6) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height + dy);
      await page.waitForTimeout(60);
      opened = (await canvas.evaluate((c) => (c as HTMLElement).style.cursor)) === 'pointer';
    }
    expect(opened, `${scene}: an item is under the pointer`).toBe(true);
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).not.toBe(url);
  }
});

test('each drawing is used once in the code', () => {
  const src = fileURLToPath(new URL('../src', import.meta.url));
  const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx$/.test(e.name) ? [path.join(dir, e.name)] : []));
  const code = files(src).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const name of Object.keys(DRAWINGS)) expect.soft(code.match(new RegExp(`art=["']${name}["']`, 'g'))?.length ?? 0, name).toBe(1);
});
