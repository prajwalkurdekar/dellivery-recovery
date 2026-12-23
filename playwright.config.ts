import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser-tests',
  use: { baseURL: 'http://127.0.0.1:3108', channel: process.env.PLAYWRIGHT_CHANNEL || 'chromium' },
  webServer: {
    command: 'node src/server.mjs',
    url: 'http://127.0.0.1:3108/health',
    env: { PORT: '3108', ENABLE_EVAL_HOOKS: 'false' },
    reuseExistingServer: false
  }
});
