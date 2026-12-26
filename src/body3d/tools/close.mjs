// A closer look: node close.mjs <out.jpg> <id> <time> <turn,rise,zoom,raise> ...
import fs from 'node:fs';
import { bytesOf, withPage } from './browser.mjs';
const [, , out, id, time, ...views] = process.argv;
await withPage('?bare', async (page) => {
  const parts = [];
  for (const v of views) {
    const [turn, rise, zoom, raise] = v.split(',').map(Number);
    parts.push(await page.evaluate(([id, time, turn, rise, zoom, raise]) => window.sheet([{ id, time, turn, rise }], { size: 560, across: 1, zoom, raise }), [id, Number(time), turn, rise, zoom, raise]));
  }
  const all = await page.evaluate(async (parts) => {
    const c = document.createElement('canvas'); c.width = 560 * parts.length; c.height = 560;
    for (const [i, p] of parts.entries()) { const im = new Image(); im.src = p; await im.decode(); c.getContext('2d').drawImage(im, i * 560, 0); }
    return c.toDataURL('image/jpeg', 0.9);
  }, parts);
  fs.writeFileSync(out, bytesOf(all));
}, { width: 400, height: 300 });
