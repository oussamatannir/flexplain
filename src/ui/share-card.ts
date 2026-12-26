// Draws the picture to save or share, on the device. Nothing is uploaded.
import { exercise } from '../content/exercises.ts';
import { stillOf } from '../contracts/body3d.ts';
import type { FinishSummary, Session } from '../contracts/types.ts';
import { asset } from './content.ts';
import { COURT, FLOOR, SLOT_LINE } from './floor.ts';
import { big, longDate, num, plural } from './format.ts';
import { lineOf } from './lines.ts';

const W = 1080;
const H = 1350;
const FONT = 'Archivo, sans-serif';

async function picture(src: string): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = src;
  try { await img.decode(); return img; } catch { return null; }
}
function fit(c: CanvasRenderingContext2D, text: string, max: number): string {
  if (c.measureText(text).width <= max) return text;
  let t = text;
  while (t && c.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export async function drawCard(session: Session, sum: FinishSummary, unit: string, body: Blob | null, example: boolean): Promise<Blob> {
  await Promise.all([500, 700, 800].map((w) => document.fonts.load(`${w} 40px Archivo`)));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('This browser cannot draw the card.');
  const done = session.items.filter((i) => i.results.some((r) => !r.finding));
  const main = done[0]?.prescription.exerciseId ?? 'squat';

  c.fillStyle = '#0c5148';
  c.fillRect(0, 0, W, H);
  const light = c.createLinearGradient(0, 420, 0, 900);
  light.addColorStop(0, '#0c514800');
  light.addColorStop(0.45, '#4c786e');
  light.addColorStop(1, '#0c5148');
  c.fillStyle = light;
  c.fillRect(0, 420, W, 480);
  // The hall floor from the app, standing behind the body.
  const bx = 760;
  c.save();
  c.beginPath();
  c.rect(0, 0, W, 900);
  c.clip();
  c.translate(bx - FLOOR.width / 2, 20);
  c.globalAlpha = 0.4;
  c.fillStyle = '#dfeee8';
  for (const d of COURT) c.fill(new Path2D(d));
  c.globalAlpha = 1;
  c.fillStyle = lineOf(main);
  c.fill(new Path2D(SLOT_LINE[exercise(main).slot]));
  c.restore();
  if (body) {
    const url = URL.createObjectURL(body);
    const img = await picture(url);
    if (img) c.drawImage(img, bx - 360, 60, 720, 830);
    URL.revokeObjectURL(url);
  } else {
    const img = await picture(asset(stillOf(main)));
    if (img) c.drawImage(img, bx - 300, 240, 600, 600);
  }

  c.textBaseline = 'alphabetic';
  c.fillStyle = '#f3f8f4';
  c.font = `800 40px ${FONT}`;
  c.fillText('Flexplain', 72, 112);
  c.fillStyle = '#cfe3dc';
  c.font = `500 30px ${FONT}`;
  c.fillText(longDate(session.day), 72, 158);
  if (example) c.fillText('Example data', 72, 200);
  c.fillStyle = '#f3f8f4';
  c.font = `800 150px ${FONT}`;
  c.fillText(String(sum.sets), 66, 470);
  c.font = `700 44px ${FONT}`;
  c.fillText(sum.sets === 1 ? 'set' : 'sets', 72, 524);
  c.fillText(`in ${plural(sum.minutes, 'minute')}`, 72, 578);
  if (sum.lifted > 0) { c.font = `500 34px ${FONT}`; c.fillStyle = '#cfe3dc'; c.fillText(`${big(sum.lifted)} ${unit} moved`, 72, 634); }

  const rows = done.slice(0, 6);
  const top = 925;
  const step = rows.length > 5 ? 66 : 76;
  rows.forEach((item, i) => {
    const y = top + i * step;
    const work = item.results.filter((r) => !r.finding);
    const x0 = 590;
    const x1 = W - 72;
    c.fillStyle = '#f3f8f4';
    c.font = `700 34px ${FONT}`;
    c.textAlign = 'left';
    c.fillText(fit(c, exercise(item.prescription.exerciseId).name, x0 - 100), 72, y + 12);
    c.strokeStyle = lineOf(item.prescription.exerciseId);
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(x0, y);
    c.lineTo(x1 - 150, y);
    work.forEach((_, n) => { const x = x0 + 4 + ((x1 - 158 - x0) * n) / Math.max(1, work.length - 1); c.moveTo(x, y - 17); c.lineTo(x, y + 17); });
    c.stroke();
    const best = work.reduce((a, b) => ((b.weight?.value ?? 0) > (a.weight?.value ?? 0) || (!b.weight && b.done > a.done) ? b : a), work[0]!);
    c.textAlign = 'right';
    c.fillText(best.weight ? `${num(best.weight.value)} ${best.weight.unit}` : `${best.done} ${exercise(item.prescription.exerciseId).measure === 'seconds' ? 's' : 'reps'}`, x1, y + 12);
  });
  c.textAlign = 'left';
  if (done.length > rows.length) { c.fillStyle = '#cfe3dc'; c.font = `500 28px ${FONT}`; c.fillText(`and ${done.length - rows.length} more`, 72, top + rows.length * step + 4); }
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('This browser cannot save the card.'))), 'image/png'));
}
