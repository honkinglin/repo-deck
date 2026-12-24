import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:5173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'pnpm dev', url: 'http://localhost:5173', reuseExistingServer: true },
    // 生成器测的是构建产物，和线上一致。
    { command: 'pnpm build:site && pnpm preview:site', url: 'http://localhost:5174', reuseExistingServer: false },
  ],
});
