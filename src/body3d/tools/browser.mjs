// Opens the preview page in a browser with a real graphics chip, and closes everything again.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

export async function withPage(path, work, viewport = { width: 1280, height: 580 }, before) {
  const server = await createServer({ configFile: new URL('./vite.config.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport });
    if (before) await page.addInitScript(before);
    page.on('pageerror', (e) => console.error('page:', e.message));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('page:', m.text()); });
    await page.goto(`http://127.0.0.1:5181/preview.html${path}`);
    await page.waitForFunction(() => window.ready, null, { timeout: 45000 });
    await work(page);
  } finally { await browser.close(); await server.close(); }
}
export const bytesOf = (address) => Buffer.from(address.slice(address.indexOf(',') + 1), 'base64');
