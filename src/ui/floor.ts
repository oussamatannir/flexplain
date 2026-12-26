// The hall floor as a drawing: shown while the 3D body loads and wherever it cannot run. Same camera idea as the 3D hall.
import type { Slot } from '../contracts/types.ts';

type P = [x: number, z: number];
/** Drawing size. The body stands at the middle of the width. */
export const FLOOR = { width: 3200, height: 900 };
const CAMERA = { y: 1.75, z: 6.3, lookY: 0.84, fov: 22 };
const tilt = Math.atan2(CAMERA.y - CAMERA.lookY, CAMERA.z);
const scale = FLOOR.height / 2 / Math.tan((CAMERA.fov / 2) * (Math.PI / 180));
const project = ([x, z]: P): [number, number] => {
  const dz = CAMERA.z - z;
  const depth = dz * Math.cos(tilt) + CAMERA.y * Math.sin(tilt);
  const up = dz * Math.sin(tilt) - CAMERA.y * Math.cos(tilt);
  return [FLOOR.width / 2 + (x / depth) * scale, FLOOR.height / 2 - (up / depth) * scale];
};
/** Where the feet are, as a share of the height. */
export const FEET = project([0, 0])[1] / FLOOR.height;

/** A painted stripe of a real width with square corners, so it gets thinner in the distance. */
function stripe(path: P[], width: number): string {
  const side = (a: P, b: P): P => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const edge = (sign: 1 | -1) => path.map((p, i) => {
    const before = i ? side(path[i - 1]!, p) : side(p, path[1]!);
    const after = i < path.length - 1 ? side(p, path[i + 1]!) : before;
    const mid: P = [before[0] + after[0], before[1] + after[1]];
    const l = Math.hypot(...mid);
    const k = (sign * width) / 2 / Math.max(0.4, (mid[0] * before[0] + mid[1] * before[1]) / l) / l;
    return project([p[0] + mid[0] * k, p[1] + mid[1] * k]).map((n) => n.toFixed(1)).join(' ');
  });
  return `M${edge(1).join('L')}L${edge(-1).reverse().join('L')}Z`;
}
const arc = (cx: number, cz: number, r: number, from: number, to: number, n = 72): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [cx + Math.cos(t) * r, cz + Math.sin(t) * r];
  });
const { PI } = Math;

export const COURT = [stripe([[-1, -9], [-1, -1.7], [9, -1.7]], 0.05), stripe([[2.6, -9], [2.6, 4]], 0.05)];
export const COURT_FAR = [stripe([[-1.4, -4.6], [9, -4.6]], 0.05), stripe(arc(0, -4.6, 1.4, 0, PI), 0.05)];
/** The same markings as in `body3d/hall.ts`, which cannot be imported here without loading three.js. */
export const SLOT_LINE: Record<Slot, string> = {
  push: stripe(arc(0, 0, 0.95, -PI / 2, 1.5 * PI, 120), 0.07),
  squat: stripe([[-0.66, -1.2], [-0.66, 0.95], [0.66, 0.95], [7, -1.6]], 0.07),
  hinge: stripe(arc(0, -0.3, 1.15, 0.01 * PI, 0.99 * PI), 0.07),
  pull: stripe([[-0.72, -7], [-0.72, 1], [0.72, 1], [0.72, -7]], 0.07),
  'single-leg': stripe([[-0.42, 1.7], [-0.42, -7]], 0.07) + stripe([[0.42, 1.7], [0.42, -7]], 0.07),
  core: stripe([[-1.3, 1.15], [1.3, 1.15], [1.3, -1], [-1.3, -1], [-1.3, 1.15]], 0.07),
  small: stripe([[0, 1.05], [0.95, -0.45], [-0.95, -0.45], [0, 1.05]], 0.07),
};
