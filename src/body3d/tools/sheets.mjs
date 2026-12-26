// One picture per movement: front, side and between, at four moments. Usage: node sheets.mjs <out folder> [id ...]
import fs from 'node:fs';
import path from 'node:path';
import { bytesOf, withPage } from './browser.mjs';

const [, , out, ...ids] = process.argv;
fs.mkdirSync(out, { recursive: true });
await withPage('?bare', async (page) => {
  for (const id of ids) {
    const address = await page.evaluate(async (id) => {
      const t = window.timesOf(id);
      if (t.missing) throw new Error(`${id}: no movement`);
      const times = [0, t.still * 0.5, t.still, t.still + (t.duration - t.still) * 0.45], rise = (a) => a;
      return window.sheet([[0, 12], [90, 6], [t.turn, 14], [t.turn + 150, 14]].flatMap(([turn, up]) => times.map((time) => ({ id, time, turn, rise: rise(up) }))), { size: 300, across: 4 });
    }, id);
    fs.writeFileSync(path.join(out, `${id}.jpg`), bytesOf(address));
    console.log(path.join(out, `${id}.jpg`));
  }
}, { width: 400, height: 300 });
