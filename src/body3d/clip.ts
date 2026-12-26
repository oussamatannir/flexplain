// Stored movements: a list of poses, and the blend between two of them.
import { Quaternion, Vector3 } from 'three';
import type { Prop } from './movement.ts';
import type { Vec3 } from './rig.ts';

/** What the stage shows: one rotation per joint, where the hips are, and where the equipment is. */
export class Frame {
  readonly turns: Float32Array; // x, y, z, w per joint
  readonly hips = new Vector3();
  readonly props: { position: Vector3; rotation: Quaternion }[];
  constructor(joints: number, props: number) {
    this.turns = new Float32Array(joints * 4);
    this.props = Array.from({ length: props }, () => ({ position: new Vector3(), rotation: new Quaternion() }));
  }
  /** `this` = part of the way `k` from `a` to `b`. Equipment only blends between frames of the same movement. */
  mix(a: Frame, b: Frame, k: number): void {
    const A = a.turns, B = b.turns, T = this.turns;
    for (let i = 0; i < T.length; i += 4) {
      const dot = A[i]! * B[i]! + A[i + 1]! * B[i + 1]! + A[i + 2]! * B[i + 2]! + A[i + 3]! * B[i + 3]!, s = dot < 0 ? -k : k;
      let sum = 0;
      for (let c = i; c < i + 4; c++) { const v = A[c]! * (1 - k) + B[c]! * s; T[c] = v; sum += v * v; }
      sum = 1 / Math.sqrt(sum);
      for (let c = i; c < i + 4; c++) T[c]! *= sum;
    }
    this.hips.lerpVectors(a.hips, b.hips, k);
    this.props.forEach((p, i) => {
      const from = a.props[i], to = b.props[i];
      if (!from || !to) return;
      p.position.lerpVectors(from.position, to.position, k);
      p.rotation.slerpQuaternions(from.rotation, to.rotation, k);
    });
  }
}

/** What is known about a stored movement without its poses. */
export interface ClipInfo {
  duration: number; still: number; turn: number;
  props: Prop[];
  /** Number of stored poses, evenly spread over the loop. */
  frames: number;
  /** Room the figure and its equipment take over the whole movement. */
  low: Vec3; high: Vec3;
}
/** One movement's poses. Playing it is a blend of two of them, so nothing is worked out while it runs. */
export class Clip {
  readonly info: ClipInfo;
  private readonly frames: Frame[];
  constructor(info: ClipInfo, frames: Frame[]) { this.info = info; this.frames = frames; }

  /** Writes the pose at `seconds` into `out`; the loop repeats by itself. */
  sample(seconds: number, out: Frame): void {
    const n = this.frames.length, x = (((seconds / this.info.duration) % 1) + 1) * n, i = Math.floor(x);
    out.mix(this.frames[i % n]!, this.frames[(i + 1) % n]!, x - i);
  }
}
