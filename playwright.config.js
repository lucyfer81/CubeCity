import process from 'node:process'

import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright 配置（阶段 0 回归安全网）
 * smoke 只保留 chromium；webServer 自动拉起 `pnpm dev`（端口见 _config.js）
 * https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './tests',
  timeout: 120 * 1000,
  expect: {
    timeout: 5000,
    /* 截图基线允许 1% 像素差异，容忍抗锯齿/字体渲染抖动 */
    toHaveScreenshot: { maxDiffPixelRatio: 0.01 },
  },
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  reporter: [[process.env.CI ? 'github' : 'list'], ['html', { open: 'never' }]],
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: 'http://localhost:3000',
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },

  /* smoke 只需 chromium（浏览器安装也只装 chromium，见 package.json postinstall） */
  projects: [
    {
      name: 'chromium',
      testIgnore: /preview\.spec\.js/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      /* 生产构建：验证 smoke、旧存档及技术栈基线 */
      name: 'preview-chromium',
      testMatch: /(?:preview|legacy-save|tech-stack-baseline)\.spec\.js/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' },
    },
  ],

  /* chromium 项目用 dev server；preview-chromium 项目每次先构建再预览，不复用已有服务 */
  webServer: [
    {
      command: 'pnpm dev',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 120 * 1000,
    },
    {
      command: 'pnpm build && pnpm preview --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      timeout: 180 * 1000,
    },
  ],
})
