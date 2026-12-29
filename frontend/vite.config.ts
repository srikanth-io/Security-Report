import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'node:path';

// Dev server binds to 127.0.0.1:3000 (API is on :3001). All /api calls
// proxy to the API so the browser sees them as same-origin — SameSite=Strict
// cookies work, no CORS headers needed. Production hosting would stay
// local only and serve the built assets behind the same host.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
    // Playwright's downloads land there; watching one that is still locked stops Vite on Windows.
    watch: { ignored: ['**/e2e/.results/**'] },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
