// Pictures and frame times of the real stage. Usage: node stage.mjs <out folder> [id ...]
import fs from 'node:fs';
import path from 'node:path';
import { withPage } from './browser.mjs';

const [, , out, ...ids] = process.argv;
fs.mkdirSync(out, { recursive: true });
await withPage('', async (page) => {
  await page.evaluate(() => { document.querySelector('nav').hidden = true; });
  for (const id of ids) {
    const times = await page.evaluate(async (id) => {
      const s = window.stage; s.play(id); s.tint(window.tintOf(id)); s.line(window.exercise(id).slot);
      await new Promise((r) => setTimeout(r, 2200));
      const list = []; let last = performance.now();
      for (let i = 0; i < 200; i++) { await new Promise(requestAnimationFrame); const now = performance.now(); list.push(now - last); last = now; }
      list.sort((a, b) => a - b);
      const spots = Object.keys(window.tintOf(id)).map((m) => [m, s.where(m)]);
      return { median: list[100], slowest: list[190], spots };
    }, id);
    await page.screenshot({ path: path.join(out, `stage-${id}.png`) });
    console.log(id, `between frames: median ${times.median.toFixed(1)} ms, slowest 5 % from ${times.slowest.toFixed(1)} ms`, JSON.stringify(times.spots.map(([m, p]) => [m, p && [Math.round(p.x), Math.round(p.y)]])));
  }
});
