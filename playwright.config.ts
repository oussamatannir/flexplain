import { defineConfig, devices } from '@playwright/test';

// Runs against the real build with the website's security headers: `npm run build`, then `npm run e2e`.
// `CI=1` is for computers without Edge or a graphics card, such as GitHub's: Playwright's own Chromium, the 3D body drawn
// by the processor, less motion and more time.
const graphics = process.env.CI
  ? { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } }
  : { channel: 'msedge', launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } };
/** `SITE=https://… npm run e2e` tests a published copy instead of the local build. */
const site = process.env.SITE;
export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.ts', workers: 1, timeout: process.env.CI ? 180_000 : 60_000, reporter: 'list',
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
  use: { baseURL: site ?? 'http://127.0.0.1:4173/', contextOptions: { reducedMotion: process.env.CI ? 'reduce' : 'no-preference' } },
  webServer: site ? undefined : { command: 'npm start', url: 'http://127.0.0.1:4173/', reuseExistingServer: false },
  projects: [
    { name: 'laptop', use: { viewport: { width: 1280, height: 580 }, ...graphics } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...graphics } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } }, // Safari's engine: `npx playwright install webkit`
  ],
});
