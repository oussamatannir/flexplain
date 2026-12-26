// The cost of one picture in the hall, for every ready movement: from the start of the work until the graphics chip is done
// (forced by reading a pixel back). Usage: node measure.mjs [id ...]
import { withPage } from './browser.mjs';

const [, , ...some] = process.argv, pad = (n) => n.toFixed(1).padStart(5);
const wrapped = () => {
  const real = window.requestAnimationFrame.bind(window); window.costs = [];
  window.requestAnimationFrame = (f) => real((now) => {
    const gl = document.querySelector('#c')?.getContext('webgl2'), from = performance.now(); f(now);
    if (window.measuring && gl) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); window.costs.push(performance.now() - from); }
  });
};
await withPage('', async (page) => {
  const all = [], gaps = [];
  for (const id of some.length ? some : await page.evaluate(() => window.readyIds)) {
    const r = await page.evaluate(async (id) => {
      const s = window.stage; s.play(id); s.tint(window.tintOf(id)); s.line(window.exercise(id).slot);
      await new Promise((r) => setTimeout(r, 1500));
      window.costs = []; window.measuring = true; const gaps = []; let last = performance.now();
      while (gaps.length < 100) { await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); gaps.push(now - last); last = now; }
      window.measuring = false;
      return { costs: window.costs.filter((c) => c > 0.3), gaps };
    }, id);
    all.push(...r.costs); gaps.push(...r.gaps);
    const c = r.costs.sort((a, b) => a - b), g = r.gaps.sort((a, b) => a - b);
    console.log(id.padEnd(28), `cost: median ${pad(c[c.length >> 1])} ms, slowest 5 % from ${pad(c[Math.floor(c.length * 0.95)])} ms   between pictures: ${pad(g[50])}, ${pad(g[95])} ms`);
  }
  const at = (list, k) => list.sort((a, b) => a - b)[Math.floor(list.length * k)];
  console.log('all'.padEnd(28), `cost: median ${pad(at(all, 0.5))} ms, slowest 5 % from ${pad(at(all, 0.95))} ms   between pictures: ${pad(at(gaps, 0.5))}, ${pad(at(gaps, 0.95))} ms`);
}, { width: 1280, height: 580 }, wrapped);
