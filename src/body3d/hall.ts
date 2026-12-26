// The painted floor of the sports hall. Faint lines are always there; the line of the chosen kind of exercise draws itself.
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Fog, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, type Scene } from 'three';
import { LINE_COLOURS } from '../contracts/body3d.ts';
import type { Slot } from '../contracts/types.ts';

export const BACKGROUND = '#0c5148';
type Point = [x: number, z: number];

const arc = (cx: number, cz: number, r: number, from: number, to: number, n = 120): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  });

/** A flat painted stripe along a path, with square corners. It can be drawn in part, from its start. */
function stripe(path: Point[], color: string, width: number, opacity: number): Mesh<BufferGeometry, MeshBasicMaterial> {
  const at: number[] = [], index: number[] = [], h = width / 2;
  const side = (a: Point, b: Point): Point => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  path.forEach((p, i) => {
    const before = i ? side(path[i - 1]!, p) : side(p, path[1]!), after = i < path.length - 1 ? side(p, path[i + 1]!) : before;
    const mid: Point = [before[0] + after[0], before[1] + after[1]], l = Math.hypot(...mid);
    const k = h / Math.max(0.4, (mid[0] * before[0] + mid[1] * before[1]) / l) / l; // the corner reaches further out
    at.push(p[0] + mid[0] * k, 0, p[1] + mid[1] * k, p[0] - mid[0] * k, 0, p[1] - mid[1] * k);
    if (i) { const a = i * 2 - 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  const material = new MeshBasicMaterial({ color, side: DoubleSide, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return new Mesh(geometry, material);
}
/** More points along straight parts, so that a line grows at an even pace. */
function even(path: Point[], step = 0.04): Point[] {
  const all: Point[] = [path[0]!];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) all.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return all;
}

/** Each kind of exercise has its own marking, as each sport has on a real hall floor. All pass round the figure. */
const LINES: Record<Slot, Point[][]> = {
  push: [arc(0, 0, 0.95, -90, 270)],
  squat: [[[-0.66, -1.2], [-0.66, 0.95], [0.66, 0.95], [7, -1.6]]],
  hinge: [arc(0, -0.3, 1.15, 2, 178)],
  pull: [[[-0.72, -7], [-0.72, 1], [0.72, 1], [0.72, -7]]],
  'single-leg': [[[-0.42, 1.7], [-0.42, -7]], [[0.42, 1.7], [0.42, -7]]],
  core: [[[-1.3, 1.15], [1.3, 1.15], [1.3, -1], [-1.3, -1], [-1.3, 1.15]]],
  small: [[[0, 1.05], [0.95, -0.45], [-0.95, -0.45], [0, 1.05]]],
};

export class Hall {
  readonly group = new Group();
  private readonly lines = new Map<Slot, { parts: Mesh<BufferGeometry, MeshBasicMaterial>[]; drawn: number }>();
  private lit: Slot | null = null;

  constructor(scene: Scene) {
    scene.fog = new Fog(BACKGROUND, 7, 17);
    const floor = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: '#0e5a50', roughness: 0.42, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);
    const faint: [Point[], string][] = [
      [[[-1, -9], [-1, -1.7], [9, -1.7]], '#dfeee8'], [[[2.6, -9], [2.6, 6]], '#dfeee8'],
      [[[-1.4, -4.6], [9, -4.6]], '#8fd0f2'], [arc(0, -4.6, 1.4, 0, 180), '#8fd0f2'],
    ];
    for (const [path, color] of faint) this.put(stripe(path, color, 0.05, 0.42), 0.003);
    for (const slot of Object.keys(LINES) as Slot[]) {
      const parts = LINES[slot].map((path) => stripe(even(path), LINE_COLOURS[slot], 0.07, 0.95));
      for (const part of parts) { this.put(part, 0.006); part.geometry.setDrawRange(0, 0); }
      this.lines.set(slot, { parts, drawn: 0 });
    }
    scene.add(this.group);
  }
  private put(mesh: Mesh, y: number): void { mesh.position.y = y; mesh.renderOrder = 1; this.group.add(mesh); }

  line(slot: Slot | null, atOnce: boolean): void {
    this.lit = slot;
    if (atOnce) for (const [key, line] of this.lines) this.draw(line, key === slot ? 1 : 0);
  }
  /** Moves the drawing on. True while a line grows or goes away. */
  advance(dt: number): boolean {
    let changed = false;
    for (const [key, line] of this.lines) {
      const goal = key === this.lit ? 1 : 0;
      if (line.drawn === goal) continue;
      const next = line.drawn + (goal - line.drawn) * Math.min(1, dt * (goal ? 3.2 : 8));
      this.draw(line, Math.abs(goal - next) < 0.004 ? goal : next);
      changed = true;
    }
    return changed;
  }
  private draw(line: { parts: Mesh<BufferGeometry, MeshBasicMaterial>[]; drawn: number }, k: number): void {
    line.drawn = k;
    for (const { geometry } of line.parts) geometry.setDrawRange(0, Math.round((geometry.index!.count / 6) * k) * 6);
  }
  dispose(): void {
    this.group.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  }
}
