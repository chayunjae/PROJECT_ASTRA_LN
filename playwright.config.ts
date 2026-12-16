import { defineConfig } from '@playwright/test'

const release = !!process.env.AFTERLINE_RELEASE
const baseURL = 'http://127.0.0.1:' + (release ? '4173' : '5186')

export default defineConfig({
  testDir: 'test/browser',
  testIgnore: release ? ['**/expedition.spec.ts'] : [],
  outputDir: 'test-results/playwright-output',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 9000 },
  retries: 0,
  reporter: [['line'],['json',{outputFile:'test-results/'+(release?(process.env.AFTERLINE_EDGE?'shipping-edge':'shipping'):'play')+'/checks.json'}]],
  use: {
    baseURL, viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1,
    headless: true, channel: process.env.AFTERLINE_EDGE ? 'msedge' : 'chrome',
    screenshot: 'only-on-failure', trace: 'retain-on-failure',
  },
  webServer: {
    command: release ? 'npm.cmd run preview -- --port 4173 --strictPort' : 'npm.cmd run dev -- --port 5186 --strictPort',
    url: baseURL, reuseExistingServer: release, timeout: 45_000, stdout: 'pipe',
  },
})
