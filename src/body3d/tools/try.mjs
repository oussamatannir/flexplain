// Tries every promise of the stage contract in a real browser. Usage: node try.mjs [folder for pictures]
import fs from 'node:fs';
import path from 'node:path';
import { bytesOf, withPage } from './browser.mjs';

const [, , out] = process.argv; let failed = 0;
const say = (what, ok, value) => { if (!ok) failed++; console.log(ok ? 'ok   ' : 'FAIL ', what, value ?? ''); };
const wait = (page, ms) => page.waitForTimeout(ms);
const picture = (page) => page.locator('#c').screenshot();
const same = (a, b) => Buffer.compare(a, b) === 0;

await withPage('', async (page) => {
  await page.evaluate(() => { document.querySelector('nav').hidden = true; const s = window.stage; window.picked = []; s.onPick((id) => window.picked.push(id)); s.play('squat'); s.tint({ quads: 1 }); });
  await wait(page, 2200);
  // pause, then nothing changes
  await page.evaluate(() => window.stage.pause(true)); await wait(page, 700);
  const one = await picture(page); await wait(page, 400);
  say('pause holds the picture', same(one, await picture(page)));
  // tap where the stage says that a muscle is
  const at = await page.evaluate(() => window.stage.where('quads')); const box = await page.locator('#c').boundingBox();
  await page.mouse.click(box.x + at.x, box.y + at.y); await wait(page, 100);
  await page.mouse.click(box.x + 15, box.y + 40); await wait(page, 100);
  const picked = await page.evaluate(() => window.picked);
  say('a tap on a muscle names it, a tap beside the body gives null', picked.length === 2 && picked[0] === 'quads' && picked[1] === null, JSON.stringify(picked));
  // turning by view and by hand
  await page.evaluate(() => window.stage.view({ turn: 180 })); await wait(page, 1800);
  say('from behind, the front of the thigh is hidden and the glutes are not', await page.evaluate(() => window.stage.where('chest') === null && window.stage.where('glutes') !== null));
  await page.evaluate(() => window.stage.view({ turn: 0 })); await wait(page, 1800);
  const before = await picture(page);
  await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(840, 300, { steps: 8 }); await page.mouse.up(); await wait(page, 900);
  say('dragging turns the body', !same(before, await picture(page)) && (await page.evaluate(() => window.picked.length)) === 2);
  // across
  await page.evaluate(() => { window.stage.view({ turn: 0, across: 0.25 }); }); await wait(page, 1500);
  const left = await page.evaluate(() => window.stage.where('abs')?.x);
  say('across 0.25 puts the body a quarter in', Math.abs(left - 320) < 90, left?.toFixed(0));
  await page.evaluate(() => { window.stage.view({ across: 0.5 }); window.stage.pause(false); });
  // plates on the bar: they change in place, the movement goes on
  const parts = {};
  for (const id of ['deadlift', 'bent-over-row']) {
    await page.evaluate((id) => { window.stage.view({ turn: 40 }); window.stage.play(id); }, id); await wait(page, 2600);
    await page.evaluate(() => window.stage.pause(true)); await wait(page, 700);
    const seen = [];
    for (const plates of ['big', 'small', 'none', 'big']) {
      await page.evaluate(([id, plates]) => window.stage.play(id, plates === 'big' ? undefined : { plates }), [id, plates]); await wait(page, 250);
      seen.push(await picture(page)); parts[`${id}-${plates}`] = seen.at(-1);
    }
    say(`${id}: three loadings look different, and back at the first one the picture is the same`, !same(seen[0], seen[1]) && !same(seen[1], seen[2]) && !same(seen[0], seen[2]) && same(seen[0], seen[3]));
    await page.evaluate(() => window.stage.pause(false));
    if (out) for (const plates of ['big', 'small', 'none']) fs.writeFileSync(path.join(out, `plates-${id}-${plates}.png`), parts[`${id}-${plates}`]);
  }
  // snapshot
  const snap = await page.evaluate(async () => {
    const b = await window.stage.snapshot(540, 675), im = await createImageBitmap(b), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const corner = g.getImageData(2, 2, 1, 1).data[3], { data } = g.getImageData(0, 0, im.width, im.height); let full = 0; for (let i = 3; i < data.length; i += 4) if (data[i] > 250) full++;
    return { type: b.type, w: im.width, h: im.height, corner, share: full / (im.width * im.height), src: await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }) };
  });
  say('snapshot is a PNG of the asked size with a clear background', snap.type === 'image/png' && snap.w === 540 && snap.h === 675 && snap.corner === 0 && snap.share > 0.05, `${(snap.share * 100).toFixed(0)} % body`);
  if (out) fs.writeFileSync(path.join(out, 'snapshot.png'), bytesOf(snap.src));
  // quick changes
  await page.evaluate(async () => { for (const id of window.readyIds) { window.stage.play(id); await new Promise((r) => setTimeout(r, 40)); } window.stage.play(null); });
  await wait(page, 1200);
  say('26 changes in a second, then standing', await page.evaluate(() => ['chest', 'upper_back', 'glutes'].some((m) => window.stage.where(m))));
  const lost = await page.evaluate(() => { const c = document.querySelector('#c').getContext('webgl2'); window.stage.dispose(); try { window.stage.dispose(); } catch (e) { return String(e); } return c.getError(); });
  say('dispose, also twice', lost === 0, lost);
});
await withPage('?calm', async (page) => {
  await page.evaluate(() => { document.querySelector('nav').hidden = true; window.stage.play('deadlift'); }); await wait(page, 900);
  const one = await picture(page); await wait(page, 600);
  say('reduced motion shows one still picture', same(one, await picture(page)));
});
await withPage('?scene=plain', async (page) => {
  await page.evaluate(() => { document.querySelector('nav').hidden = true; window.stage.play('glute-bridge'); }); await wait(page, 1500);
  const clear = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(async () => { const im = await createImageBitmap(document.querySelector('#c')); const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); r(g.getImageData(3, 3, 1, 1).data[3]); }))));
  say('the plain scene has no background', clear === 0, clear);
  if (out) await page.screenshot({ path: path.join(out, 'plain.png') });
});
console.log(failed ? `${failed} failed` : 'all passed'); process.exitCode = failed ? 1 : 0;
