import { test, expect } from './fixtures';
import { serve } from './mock-api';

// Deleting a finding from its editor. API mocked: playwright test 20-delete-finding --no-deps
const URL = '/engagements/eng-0/rounds/r-0/findings/f-0';
const ok = (rObj: unknown) => ({ json: { rCode: 200, rObj, rMsg: [] } });

for (const issuedBefore of [false, true]) {
  test(issuedBefore ? 'a finding from an issued round has no delete button' : 'a draft finding is deleted after confirming', async ({ page }) => {
    const deleted: string[] = [];
    const round = { id: 'r-0', seq: 2, label: 'R1', kind: 'retest', status: 'draft' };
    const history = [{ id: 'h', status: 'Confirmed', severity: 'Medium', cvssScore: 4.3, round }];
    if (issuedBefore) history.unshift({ ...history[0], id: 'h0', round: { ...round, id: 'r-old', seq: 1, label: 'v1.0', status: 'issued' } });
    await serve(page, 'authed', 'full');
    await page.route(/getRoundFinding\//, (r) =>
      r.fulfill(ok({ id: 's', roundId: 'r-0', findingId: 'f-0', status: 'Confirmed', severity: 'Medium', cvssScore: 4.3, cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N', description: ['Text'], impact: [], steps: [], remediation: [], evidence: [] })));
    await page.route(/getFinding\//, (r) =>
      r.fulfill(ok({ id: 'f-0', code: 'F-001', title: 'Example', shortTitle: null, owaspTop10: null, owaspApi: null, cweIds: [], affectedAsset: null, closureCriterion: null, parent: null, children: [], related: [] })));
    await page.route(/getFindingHistory\//, (r) => r.fulfill(ok(history)));
    await page.route(/deleteFinding\//, (r) => {
      deleted.push(`${r.request().method()} ${r.request().url().split('/').pop()}`);
      return r.fulfill(ok({ ok: true }));
    });

    await page.goto(URL);
    await expect(page.locator('#finding-title')).toHaveValue('Example');
    const button = page.getByRole('button', { name: 'Delete finding' });
    if (issuedBefore) return expect(button).toHaveCount(0);

    await button.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Delete F-001?');
    expect(deleted).toEqual([]);
    await dialog.getByRole('button', { name: 'Delete finding' }).click();
    await expect(page).not.toHaveURL(new RegExp(URL));
    expect(deleted).toEqual(['DELETE f-0']);
  });
}
