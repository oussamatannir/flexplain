// Simple equipment of our own, drawn from boxes and cylinders. Bars lie along x, centred on the grip line.
import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, type Material, Mesh, MeshLambertMaterial, type Object3D } from 'three';
import type { PlayOptions } from '../contracts/body3d.ts';
import type { Prop } from './movement.ts';

export const BAR_RADIUS = 0.014;
interface Plate { x: number; radius: number; width: number }
export type Loading = NonNullable<PlayOptions['plates']>;
/** What can be on each side of the bar. The first big one has the usual size, which gives a deadlift its start height. */
export const PLATES: Record<Loading, Plate[]> = {
  none: [], small: [{ x: 0.7, radius: 0.115, width: 0.022 }],
  big: [{ x: 0.71, radius: 0.225, width: 0.045 }, { x: 0.752, radius: 0.14, width: 0.03 }],
};
export const HEAD = { x: 0.105, radius: 0.052, width: 0.075 };
export const PAD = { width: 0.29, thickness: 0.07, seat: 0.4, back: 0.8 };
const PULL_UP = { half: 0.62, radius: 0.016 };

const paint = (color: string) => new MeshLambertMaterial({ color });
const steel = paint('#c3cbcb'), iron = paint('#262b30'), rubber = paint('#363c42'), pad = paint('#20303a'), frame = paint('#9aa6a6');

function add(parent: Object3D, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
/** A cylinder along x. */
const rod = (g: Object3D, radius: number, length: number, x: number, material: Material = steel, sides = 24) => {
  add(g, new CylinderGeometry(radius, radius, length, sides).rotateZ(Math.PI / 2), material, x);
};
const box = (g: Object3D, w: number, h: number, d: number, x: number, y: number, z: number, material: Material = frame) =>
  add(g, new BoxGeometry(w, h, d), material, x, y, z);

/** All loadings are there from the start, one group each; `load` shows one of them. */
function barbell(g: Group) {
  rod(g, BAR_RADIUS, 1.36, 0);
  for (const s of [-1, 1]) {
    rod(g, 0.036, 0.02, s * 0.68); // shoulder of the sleeve
    rod(g, 0.024, 0.28, s * 0.82);
  }
  for (const [name, plates] of Object.entries(PLATES)) {
    const set = new Group(), last = plates.at(-1);
    set.name = name;
    g.add(set);
    if (last) for (const s of [-1, 1]) {
      for (const p of plates) {
        rod(set, p.radius, p.width, s * p.x, iron, 48);
        rod(set, p.radius * 0.82, p.width + 0.004, s * p.x, rubber, 48);
        rod(set, p.radius * 0.3, p.width + 0.007, s * p.x, steel, 32);
      }
      rod(set, 0.034, 0.03, s * (last.x + last.width / 2 + 0.018)); // collar
    }
  }
  load(g, 'big');
}
/** Changes what is on a bar; other equipment has nothing to change. */
export function load(prop: Object3D, plates: Loading) {
  for (const part of prop.children) if (part.name in PLATES) part.visible = part.name === plates;
}

function dumbbell(g: Group) {
  rod(g, 0.015, 0.16, 0);
  for (const s of [-1, 1]) {
    rod(g, HEAD.radius, HEAD.width, s * HEAD.x, iron, 6);
    rod(g, HEAD.radius * 0.62, 0.006, s * (HEAD.x + HEAD.width / 2), steel, 24);
  }
}

/** The back rest is hinged at the group's origin and rises towards +z; the seat runs towards -z. */
function bench(g: Group, seat: number, incline: number) {
  const { width, thickness, back } = PAD, rise = (incline * Math.PI) / 180;
  box(g, width, thickness, PAD.seat - 0.012, 0, seat - thickness / 2, -PAD.seat / 2 - 0.006, pad);
  const rest = new Group();
  rest.position.y = seat;
  rest.rotation.x = -rise;
  g.add(rest);
  box(rest, width, thickness, back, 0, -thickness / 2, back / 2 + 0.006, pad);
  const top = seat - thickness, z0 = -PAD.seat + 0.08, z1 = back * 0.72;
  box(g, 0.06, 0.05, z1 - z0, 0, top - 0.025, (z0 + z1) / 2);
  for (const z of [z0, z1]) {
    box(g, 0.05, top - 0.06, 0.05, 0, top / 2, z);
    box(g, 0.42, 0.045, 0.06, 0, 0.0225, z);
  }
  const up = back * 0.6 * Math.sin(rise);
  if (up > 0.08) box(g, 0.04, up, 0.04, 0, top + up / 2 - 0.03, back * 0.6 * Math.cos(rise));
}

function pullUpBar(g: Group, height: number) {
  rod(g, PULL_UP.radius, PULL_UP.half * 2, 0);
  for (const s of [-1, 1]) {
    box(g, 0.05, height + 0.03, 0.05, s * PULL_UP.half, 0.015 - height / 2, 0);
    box(g, 0.07, 0.04, 0.8, s * PULL_UP.half, 0.02 - height, 0);
  }
}

export function build(prop: Prop): Group {
  const g = new Group();
  if (prop.kind === 'barbell') barbell(g);
  else if (prop.kind === 'dumbbell') dumbbell(g);
  else if (prop.kind === 'bench') bench(g, prop.seat, prop.incline);
  else pullUpBar(g, prop.y);
  return g;
}
export function drop(prop: Object3D) {
  prop.removeFromParent();
  prop.traverse((o) => { if (o instanceof Mesh) (o as Mesh).geometry.dispose(); });
}
