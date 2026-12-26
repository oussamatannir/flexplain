// The still pictures: every ready movement at its hardest point, cut out, 480 x 480 WebP of at most 40 KB, standing on the
// lower edge. Also one overview of them all. Usage: node stills.mjs <stills folder> <overview.jpg>
import fs from 'node:fs';
import path from 'node:path';
import { bytesOf, withPage } from './browser.mjs';

const [, , out, overview] = process.argv, SIZE = 480, MOST = 40 * 1024;
fs.mkdirSync(out, { recursive: true });
await withPage('?bare', async (page) => {
  const ids = await page.evaluate(() => window.readyIds), made = [];
  for (const id of ids) {
    const pictures = await page.evaluate(async ([id, SIZE]) => {
      const t = window.timesOf(id), wide = 1400;
      const im = new Image();
      im.src = await window.sheet([{ id, time: t.still, turn: t.turn, rise: 12 }], { size: wide, across: 1, back: null, grid: false, zoom: 0.72, type: 'image/png' });
      await im.decode();
      const c = document.createElement('canvas'); c.width = c.height = wide;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const { data } = g.getImageData(0, 0, wide, wide); let l = wide, r = 0, u = wide, d = 0;
      for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) if (data[(y * wide + x) * 4 + 3] > 8) { l = Math.min(l, x); r = Math.max(r, x); u = Math.min(u, y); d = Math.max(d, y); }
      if (l === 0 || u === 0 || r === wide - 1 || d === wide - 1) throw new Error(`${id}: cut off`);
      const side = Math.max(r - l, d - u) / 0.92, s = document.createElement('canvas'); s.width = s.height = SIZE;
      const h = s.getContext('2d'); h.imageSmoothingQuality = 'high';
      h.drawImage(c, (l + r) / 2 - side / 2, d + side * 0.04 - side, side, side, 0, 0, SIZE, SIZE);
      return [0.9, 0.8, 0.7, 0.6, 0.5].map((q) => s.toDataURL('image/webp', q));
    }, [id, SIZE]);
    const bytes = pictures.map(bytesOf).find((b) => b.length <= MOST);
    if (!bytes) throw new Error(`${id}: larger than ${MOST} bytes`);
    fs.writeFileSync(path.join(out, `${id}.webp`), bytes);
    made.push([id, `data:image/webp;base64,${bytes.toString('base64')}`]);
    console.log(id, (bytes.length / 1024).toFixed(1), 'KB');
  }
  if (overview) fs.writeFileSync(overview, bytesOf(await page.evaluate(async (made) => {
    const across = 7, w = 270, c = document.createElement('canvas'); c.width = across * w; c.height = Math.ceil(made.length / across) * (w + 26);
    const g = c.getContext('2d'); g.fillStyle = '#4c786e'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.textAlign = 'center';
    for (const [i, [id, src]] of made.entries()) {
      const im = new Image(); im.src = src; await im.decode();
      const x = (i % across) * w, y = Math.floor(i / across) * (w + 26);
      g.drawImage(im, x, y, w, w); g.fillText(id, x + w / 2, y + w + 14);
    }
    return c.toDataURL('image/jpeg', 0.9);
  }, made)));
}, { width: 400, height: 300 });
