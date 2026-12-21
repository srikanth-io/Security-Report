import { test, expect, USER } from './fixtures';

// Sign-in screen behaviour, with no stored session.
test.describe('Authentication', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('protected routes redirect to sign-in', async ({ page }) => {
    await page.goto('/engagements');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('#username')).toBeVisible();
  });

  test('wrong password shows an error and stays on sign-in', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#username', USER.username);
    await page.fill('#password', 'not-the-password-123!');
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('Log In stays disabled until both fields are filled', async ({ page }) => {
    await page.goto('/login');
    const submit = page.getByRole('button', { name: /^log in$/i });
    await expect(submit).toBeDisabled();
    await page.fill('#username', USER.username);
    await expect(submit).toBeDisabled();
    await page.fill('#password', 'x');
    await expect(submit).toBeEnabled();
  });

  test('password field can be revealed', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#password', 'abc');
    await expect(page.locator('#password')).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: /show password/i }).click();
    await expect(page.locator('#password')).toHaveAttribute('type', 'text');
  });

  test('sign in, then sign out from the profile menu', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#username', USER.username);
    await page.fill('#password', USER.password);
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Open profile menu' }).click();
    await page.getByRole('menuitem', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('terms and privacy pages open without a session', async ({ page }) => {
    for (const path of ['/terms', '/privacy']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
  });
});
