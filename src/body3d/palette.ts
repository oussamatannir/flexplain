// One small texture colours every structure of the body: a cell each, eight rows from its darkest to its full shade.
import { DataTexture, LinearFilter, NearestFilter, NoColorSpace, RGBAFormat, SRGBColorSpace } from 'three';
import type { MuscleId } from '../contracts/types.ts';
import type { RigData } from './rig.ts';

const PLAIN = [205, 214, 210], WARM = [245, 162, 127], HOT = [240, 72, 44]; // no work, some, much
const WARM_AT = 0.45;
const mixOf = (k: number, c: number) =>
  k < WARM_AT ? PLAIN[c]! + (WARM[c]! - PLAIN[c]!) * (k / WARM_AT) : WARM[c]! + (HOT[c]! - WARM[c]!) * ((k - WARM_AT) / (1 - WARM_AT));

export class Palette {
  readonly texture: DataTexture;
  /** The same cells with the number of the muscle in red (1 based, 0 for none), to find what was tapped. */
  readonly ids: DataTexture;
  readonly muscles: MuscleId[];
  /** Muscle numbers per cell; a patch shows the muscle beneath as well as the one that covers it. */
  readonly owners: number[][];
  private readonly data: RigData;
  private readonly plain: number[][];
  private readonly now: Float32Array;
  private readonly goal: Float32Array;
  private readonly speed: Float32Array;

  constructor(data: RigData) {
    const { width, height, cells, cellPixels, rows } = data.palette;
    this.data = data;
    this.muscles = Object.keys(data.muscles) as MuscleId[];
    this.owners = Array.from({ length: cells }, () => []);
    this.muscles.forEach((m, i) => data.muscles[m].forEach((cell) => this.owners[cell]!.push(i)));
    for (const [cell, ...names] of data.patches) this.owners[cell as number] = names.map((n) => this.muscles.indexOf(n as MuscleId));
    this.plain = Array.from({ length: cells }, () => PLAIN);
    for (const { id, color, cells: [from, to] } of data.layers) {
      if (id !== 'muscles' && id !== 'shell') for (let c = from!; c <= to!; c++) this.plain[c] = color;
    }
    this.now = new Float32Array(this.muscles.length); this.goal = this.now.slice(); this.speed = this.now.slice();
    this.texture = new DataTexture(new Uint8Array(width * height * 4).fill(255), width, height, RGBAFormat);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.ids = new DataTexture(new Uint8Array(width * height * 4), width, height, RGBAFormat);
    this.ids.colorSpace = NoColorSpace;
    this.ids.minFilter = this.ids.magFilter = NearestFilter;
    const ids = this.ids.image.data as Uint8Array;
    this.owners.forEach((own, cell) => {
      for (let y = 0; y < rows; y++) for (let p = 0; p < cellPixels; p++) {
        const i = (y * width + cell * cellPixels + p) * 4;
        ids[i] = (own[0] ?? -1) + 1; ids[i + 3] = 255;
      }
    });
    this.ids.needsUpdate = true;
    this.paint();
  }

  tint(muscles: Partial<Record<MuscleId, number>>, atOnce: boolean): void {
    this.muscles.forEach((m, i) => {
      this.goal[i] = Math.min(1, Math.max(0, muscles[m] ?? 0));
      this.speed[i] = Math.abs(this.goal[i]! - this.now[i]!) / 0.5;
    });
    if (atOnce) { this.now.set(this.goal); this.paint(); }
  }

  /** Moves the colours on by `dt` seconds. True while they change. */
  advance(dt: number): boolean {
    let changed = false;
    for (let i = 0; i < this.now.length; i++) {
      const left = this.goal[i]! - this.now[i]!;
      if (!left) continue;
      const move = this.speed[i]! * dt;
      this.now[i] = Math.abs(left) <= move + 1e-4 ? this.goal[i]! : this.now[i]! + Math.sign(left) * move;
      changed = true;
    }
    if (changed) this.paint();
    return changed;
  }

  private paint(): void {
    const { width, cells, cellPixels, rows, shadeMin } = this.data.palette, pixels = this.texture.image.data as Uint8Array;
    for (let cell = 0; cell < cells; cell++) {
      let k = 0;
      for (const m of this.owners[cell]!) k = Math.max(k, this.now[m]!);
      const rgb = k > 0 ? [mixOf(k, 0), mixOf(k, 1), mixOf(k, 2)] : this.plain[cell]!;
      for (let y = 0; y < rows; y++) {
        const f = shadeMin + (1 - shadeMin) * (y / (rows - 1));
        for (let p = 0; p < cellPixels; p++) {
          const i = (y * width + cell * cellPixels + p) * 4;
          pixels[i] = rgb[0]! * f; pixels[i + 1] = rgb[1]! * f; pixels[i + 2] = rgb[2]! * f;
        }
      }
    }
    this.texture.needsUpdate = true;
  }
}
