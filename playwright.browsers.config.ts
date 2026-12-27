import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

// 在 Firefox 和 WebKit（Safari 的内核）里跑同一套测试。先运行 pnpm exec playwright install firefox webkit。
// 截图基准是 Chromium 的，各浏览器的文字渲染略有不同，所以这里不比对截图。
export default defineConfig({
  ...base,
  ignoreSnapshots: true,
  projects: [
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], deviceScaleFactor: 1 } },
  ],
});
