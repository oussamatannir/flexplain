import { defineConfig, devices } from '@playwright/test';

// Runs against the real build with the website's security headers: `npm run build`, then `npm run e2e`.
const graphics = { channel: process.env.CI ? undefined : 'msedge', launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } };
/** `SITE=https://… npm run e2e` tests a published copy instead of the local build. */
const site = process.env.SITE;
export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.ts', workers: 1, timeout: 60_000, reporter: 'list',
  use: { baseURL: site ?? 'http://127.0.0.1:4173/' },
  webServer: site ? undefined : { command: 'npm start', url: 'http://127.0.0.1:4173/', reuseExistingServer: false },
  projects: [
    { name: 'laptop', use: { viewport: { width: 1280, height: 580 }, ...graphics } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...graphics } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } }, // Safari's engine: `npx playwright install webkit`
  ],
});
