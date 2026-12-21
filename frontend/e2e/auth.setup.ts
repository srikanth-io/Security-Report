import { test as setup, expect } from '@playwright/test';
import { USER } from './fixtures';

// Signs up the e2e account on a fresh database (first run), or signs in, and
// saves the session for every other spec.
setup('sign in and store session', async ({ page }) => {
  await page.goto('/');
  const signup = page.locator('#su-username');
  const login = page.locator('#username');
  await expect(signup.or(login)).toBeVisible();
  if (await signup.isVisible()) {
    await signup.fill(USER.username);
    await page.fill('#su-firstName', 'E2E');
    await page.fill('#su-lastName', 'Tester');
    await page.fill('#su-email', USER.email);
    await page.fill('#su-password', USER.password);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /create|sign up|get started/i }).click();
  } else {
    await login.fill(USER.username);
    await page.fill('#password', USER.password);
    await page.getByRole('button', { name: /^log in$/i }).click();
  }
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  await page.context().storageState({ path: 'e2e/.auth/user.json' });
});
