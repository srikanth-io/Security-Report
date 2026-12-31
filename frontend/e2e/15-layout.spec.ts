import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect, settle, seedEngagement, uid } from './fixtures';

// Tables and forms with long, realistic data: codes, dates and labels stay on
// one line, no column is squeezed to a sliver, and no field cuts off its text.

const LONG = 'Session Token Not Invalidated on Password Change for Administrator Accounts';

async function seed(request: APIRequestContext) {
  const s = await seedEngagement(request, `Layout ${uid()}`, [LONG, 'Broken Object Level Authorization on Certificate Download Endpoint']);
  const e = `/api/engagements/${s.engagementId}`;
  const post = async (path: string, data: object) => {
    const r = await request.post(path, { data });
    expect(r.ok(), `${path} ${r.status()} ${await r.text()}`).toBe(true);
    return (await r.json()).rObj;
  };
  const phase = await post(`${e}/createPhase`, { name: 'Authentication and Session Management', description: 'Login, logout, password reset and token handling', status: 'in-progress' });
  await Promise.all([
    post(`${e}/createTestCase`, { code: 'API-AUTHZ-001', title: LONG, phaseId: phase.id, owaspRef: 'API5:2023', result: 'fail', findingId: s.findings[0].id }),
    post(`${e}/createAsset`, { name: 'Certificate Issuance Portal (UAT)', url: 'https://uat-certificates.example.test/api/v5/underwriting/policies', stackNotes: 'ASP.NET Core 8 behind IIS, SQL Server 2022' }),
    post(`${e}/createTool`, { name: 'Burp Suite Professional 2026.9', use: 'Intercepting, replaying and changing requests by hand' }),
    post(`${e}/createTestAccount`, { role: 'Intermediary administrator', tenant: 'Example Insurance Brokers Limited', maskedIdentifier: 'intermediary.admin****@example.test', notes: 'Can create users for its own company only' }),
    post(`${e}/createIncident`, { date: '2026-01-07', description: 'Forty test certificates were issued while checking the rate limit on the issue endpoint.', cleanupStatus: 'Cancelled by the client' }),
    post(`${e}/createScopeNote`, { kind: 'exclusion', text: 'Payment gateway callbacks and every third-party host' }),
    post(`${e}/createIntakeItem`, { label: 'Written approval from the system owner', status: 'waiting', note: 'Asked twice, promised for Monday' }),
    post(`${e}/createAuthorization`, { approvedBy: 'Example Approver Name', approverRole: 'Head of Information Security', approvedOn: '2026-01-02', scope: 'UAT portal and its API, office hours only', validFrom: '2026-01-05', validUntil: '2027-12-30' }),
    post(`${e}/createContact`, { name: 'Example Contact Person', role: 'Project manager', email: 'project.manager@example-insurance.test', phone: '+254 700 000 000', emergency: true }),
  ]);
  return s;
}

/** What is wrong with the tables on the page now. */
const tableFaults = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const lines = (el: Element) => {
      const boxes: DOMRect[] = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const r = document.createRange();
        r.selectNodeContents(walk.currentNode);
        if (walk.currentNode.textContent!.trim()) boxes.push(...[...r.getClientRects()].filter((b) => b.width > 1));
      }
      // Boxes that overlap in height are on one line.
      let n = 0;
      let bottom = -1;
      for (const b of boxes.sort((x, y) => x.top - y.top)) if (b.top >= bottom - 4) { n++; bottom = b.bottom; }
      return n;
    };
    for (const table of document.querySelectorAll('.stack-table table')) {
      if (!table.checkVisibility()) continue;
      const box = table.parentElement!;
      if (box.scrollWidth > box.clientWidth + 1) out.push(`table scrolls sideways by ${box.scrollWidth - box.clientWidth}`);
      const blocks = getComputedStyle(table).display === 'block';
      const heads = [...table.querySelectorAll('thead th')].map((h) => h.textContent!.trim());
      if (!blocks) for (const h of table.querySelectorAll('thead th:not(.row-actions-head)')) if (h.textContent!.trim() && lines(h) > 1) out.push(`heading "${h.textContent}" wraps`);
      for (const row of table.querySelectorAll('tbody tr')) {
        [...row.children].forEach((cell, i) => {
          if (cell.matches('.row-actions, [data-edit-row]')) return;
          const text = cell.textContent!.trim();
          if (!text) return;
          const mono = cell.querySelector('.font-mono');
          // Short text and codes belong on one line; a long name may take several.
          if ((text.length <= 18 || (mono && mono.textContent!.length <= 24)) && lines(mono ?? cell) > 1) out.push(`${heads[i]}: "${text}" wraps`);
          else if (!blocks && text.length > 18 && lines(cell) > 4 && cell.getBoundingClientRect().width < 200) out.push(`${heads[i]}: "${text.slice(0, 30)}" squeezed to ${Math.round(cell.getBoundingClientRect().width)}px`);
        });
      }
    }
    return [...new Set(out)];
  });

/** Fields, lists and buttons whose text does not fit, and labels that wrap. */
const fieldFaults = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const layer = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].pop() ?? document.querySelector('main')!;
    for (const el of layer.querySelectorAll<HTMLElement>('input:not([type="checkbox"], [type="file"], [type="color"], [type="hidden"]), textarea, button')) {
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('.row-actions, .sr-only, [aria-hidden="true"]')) continue;
      const name = el.getAttribute('aria-label') ?? el.closest('[role="group"]')?.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent ?? el.textContent ?? '';
      const w = Math.round(el.getBoundingClientRect().width);
      if (w <= 1) continue;
      if (el instanceof HTMLInputElement) {
        const text = el.value || el.placeholder;
        if (!text) continue;
        const pen = document.createElement('canvas').getContext('2d')!;
        const c = getComputedStyle(el);
        pen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
        const room = el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
        const need = pen.measureText(text).width;
        // A very long value may not fit even on a line of its own.
        const line = el.closest('[data-edit-row], form, .surface, [role="dialog"]')!.clientWidth;
        if (need > room + 1 && el.clientWidth < line * 0.6) out.push(`"${name.trim().slice(0, 30)}" shows ${Math.round(room)} of ${Math.round(need)}px${el.value ? '' : ' (hint)'}: ${text.slice(0, 40)}`);
      } else if (el.matches('[aria-haspopup="listbox"], [role="combobox"]')) {
        const cut = [el, ...el.querySelectorAll<HTMLElement>('span')].find((x) => x.scrollWidth > x.clientWidth + 1 && x.clientWidth > 0 && getComputedStyle(x).overflowX !== 'visible');
        const line = el.closest('[data-edit-row], form, .surface, [role="dialog"]')?.clientWidth ?? innerWidth;
        if (cut && w < 320 && w < line * 0.6) out.push(`list "${name.trim().slice(0, 40)}" cut at ${w}px`);
      }
    }
    return [...new Set(out)];
  });

for (const width of [1440, 1024, 1000, 912, 768, 390]) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const part of ['main screens', 'engagement'] as const) test(`no table squeezes its text: ${part}`, async ({ page, request }) => {
      test.setTimeout(120_000);
      const s = await seed(request);
      const tab = (t: string, more = '') => `/engagements/${s.engagementId}?tab=${t}&round=${s.roundId}${more}`;
      const paths = ['/', '/clients', '/library', '/checklists', '/search?q=Session', '/settings/glossary', '/settings/references', '/settings/people', '/settings/security', '/settings/apiTokens', '/settings/audit', '/settings/backup'];
      for (const t of ['overview', 'workspace', 'coverage', 'findings', 'matrix', 'compare', 'enumeration']) paths.push(tab(t));
      for (const section of ['assets', 'exclusions', 'tools', 'phases', 'accounts', 'incidents']) paths.push(tab('scope', `&section=${section}`));
      for (const path of paths.filter((p) => p.includes(s.engagementId) === (part === 'engagement'))) {
        await page.goto(path);
        await settle(page);
        await page.waitForTimeout(250);
        expect.soft(await tableFaults(page), path.replace(s.engagementId, 'ID').replace(s.roundId, 'R')).toEqual([]);
        expect.soft(await fieldFaults(page), `fields ${path.replace(s.engagementId, 'ID').replace(s.roundId, 'R')}`).toEqual([]);
        if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/t${width}-${path.replace(/[^a-z]+/gi, '_').replace(/engagements_.*tab/, 'tab').slice(0, 40)}.png`, fullPage: true });
      }
    });

    test('no form cuts off its fields', async ({ page, request }) => {
      test.setTimeout(120_000);
      const s = await seed(request);
      const tab = (t: string, more = '') => `/engagements/${s.engagementId}?tab=${t}&round=${s.roundId}${more}`;
      const check = async (what: string) => {
        await page.waitForTimeout(450);
        expect.soft(await fieldFaults(page), what).toEqual([]);
        if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/f${width}-${what.replace(/[^a-z0-9]+/gi, '_')}.png` });
      };
      // Every row that is edited in place.
      const lists: [string, string][] = [['workspace', tab('workspace')], ['coverage', tab('coverage')], ...['assets', 'exclusions', 'tools', 'phases', 'accounts', 'incidents'].map((x): [string, string] => [x, tab('scope', `&section=${x}`)])];
      for (const [what, path] of lists) {
        await page.goto(path);
        await settle(page);
        for (const table of await page.locator('.stack-table').all()) {
          const menu = table.locator('td.row-actions button').first();
          if (!(await menu.count())) continue;
          await table.locator('tbody tr').first().hover();
          await menu.click();
          const edit = page.getByRole('menuitem', { name: 'Edit' });
          if (await edit.count()) {
            await edit.click();
            await check(`edit ${what}`);
            const cancel = page.locator('[data-edit-row]').getByRole('button', { name: 'Cancel' });
            if (await cancel.count()) await cancel.click();
            else await page.keyboard.press('Escape');
          } else await page.keyboard.press('Escape');
          await page.waitForTimeout(250);
        }
      }
      for (const path of ['/engagements/new', '/library?template=new', '/checklists?id=new', '/settings/account', '/settings/reportText', tab('narrative'), tab('roadmap'), `/engagements/${s.engagementId}/rounds/${s.roundId}/findings/${s.findings[0].id}`]) {
        await page.goto(path);
        await settle(page);
        await check(path.replace(s.engagementId, 'ID').replace(s.roundId, 'R').replace(s.findings[0].id, 'F'));
      }
      for (const [path, button] of [['/clients', 'Add client'], [tab('findings'), 'Add finding'], [tab('findings'), 'From library'], [tab('coverage'), 'Apply checklist'], ['/settings/apiTokens', 'Create token'], ['/settings/security', 'Change password']]) {
        await page.goto(path);
        await settle(page);
        await page.getByRole('button', { name: button, exact: true }).first().click();
        await expect(page.getByRole('dialog').first()).toBeVisible();
        await check(`dialog ${button}`);
      }
    });
  });
}
