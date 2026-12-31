import { defineConfig, devices } from '@playwright/test';

// End-to-end suite. It runs against an isolated stack so it never touches the
// tester's real data:
//   API  : http://127.0.0.1:3101 with DATABASE_URL pointing at the security_report_e2e database
//   Web  : http://127.0.0.1:3100 (e2e/vite.e2e.config.ts, proxies /api to :3101)
// Start both first (see e2e/README.md), then: pnpm test:e2e
export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/.results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { outputFolder: 'e2e/.report', open: 'never' }], ['json', { outputFile: 'e2e/.report/results.json' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 20_000,
    screenshot: 'only-on-failure',
    video: 'off',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: 'e2e/.auth/user.json' },
    },
  ],
});
