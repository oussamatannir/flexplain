// The hall at two window sizes, to compare with the approved look. Usage: node floor.mjs <out folder> <id> [across]
import path from 'node:path';
import { withPage } from './browser.mjs';

const [, , out, id, across = '0.5'] = process.argv;
await withPage('', async (page) => {
  await page.evaluate(([id, across]) => { document.querySelector('nav').hidden = true; const s = window.stage; s.view({ across: Number(across) }); s.play(id); s.tint(window.tintOf(id)); s.line(window.exercise(id).slot); }, [id, across]);
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(2600);
    await page.screenshot({ path: path.join(out, `floor-${id}-${width}.png`) });
  }
});
