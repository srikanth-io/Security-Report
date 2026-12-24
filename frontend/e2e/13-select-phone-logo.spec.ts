import { test, expect } from './fixtures';

// Type-to-select in dropdowns, the split phone field, the Kolkata time zone,
// and the logo ink following the app theme.
test.describe('Account fields and logo', () => {
  test('phone shows +91 by default and the time zone finds Kolkata by typing', async ({ page }) => {
    await page.goto('/settings/account');
    const code = page.getByRole('button', { name: 'Country code' });
    await expect(code).toHaveText('IN +91');

    // Closed field + typing picks the match straight away.
    await code.focus();
    await page.keyboard.type('united k', { delay: 40 });
    await expect(code).toHaveText('GB +44');
    await page.waitForTimeout(1000);
    await page.keyboard.type('india', { delay: 40 });
    await expect(code).toHaveText('IN +91');

    // Open list + typing highlights the match; Enter picks it.
    const zone = page.locator('#profile-time-zone');
    await zone.click();
    const list = page.locator('[role="listbox"]');
    await expect(list).toBeVisible();
    // Always below the field.
    const fb = (await zone.boundingBox())!;
    const lb = (await list.boundingBox())!;
    expect(lb.y).toBeGreaterThanOrEqual(fb.y + fb.height);
    await page.keyboard.type('kolkata', { delay: 40 });
    await expect(list.locator('[role="option"].bg-muted')).toContainText('Asia/Kolkata');
    await page.keyboard.press('Enter');
    await expect(zone).toContainText('Asia/Kolkata');
    await expect(zone).toContainText('India Standard Time');
  });

  test('the logo ink follows the app theme', async ({ page }) => {
    await page.goto('/');
    const visibleLogo = () =>
      page.locator('header img[src*="security-report-logo"]:visible').first().getAttribute('src');
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
    expect(await visibleLogo()).toBe('/security-report-logo.svg');
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    expect(await visibleLogo()).toBe('/security-report-logo-light.svg');
  });
});
