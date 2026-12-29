// Vite config for the end-to-end suite: the same app on :3100, proxying to a
// separate API on :3101 that runs against its own database (vapt_e2e), so the
// tests never touch the tester's real engagements.
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config';

export default mergeConfig(
  base,
  defineConfig({
    server: {
      port: 3100,
      // Playwright's downloads land there; watching one that is still locked stops Vite on Windows.
      watch: { ignored: ['**/e2e/.results/**'] },
      proxy: { '/api': { target: 'http://127.0.0.1:3101', changeOrigin: false } },
    },
  }),
);
