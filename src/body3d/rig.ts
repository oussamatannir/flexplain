// Named joint angles to bone rotations. Adapted from human-muscle-rig v1.1.1, viewer/src/engine/rig.ts
// (https://github.com/robin38n/human-muscle-rig), MIT License, Copyright (c) 2026 Robin Neubauer.
// The full licence text is in public/body/NOTICE.txt. Kept: compose, shoulder rhythm, collarbone, in-between joints.
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { MuscleId } from '../contracts/types.ts';

export type Vec3 = [number, number, number];
export type Side = '_r' | '_l';
export const SIDES: readonly Side[] = ['_r', '_l'];
/** Degrees by joint name, then rotation name. */
export type Angles = Record<string, Record<string, number>>;

/** What `tools/trim-data.mjs` keeps of the rig's metadata. */
export interface RigData {
  joints: { name: string; parent: string | null; position: number[]; dof: Record<string, number[]>; limits: Record<string, number[]>; ease?: { of: string; share: number } }[];
  chains: Record<string, string[]>;
  rhythm: { from: number; share: number; limit: number };
  collar: number[];
  palette: { cells: number; cellPixels: number; rows: number; width: number; height: number; shadeMin: number };
  layers: { id: string; color: number[]; cells: number[] }[];
  muscles: Record<MuscleId, number[]>;
  patches: (number | string)[][];
  stand: Angles;
}
export interface Joint {
  name: string;
  parent: number;
  rest: Vector3;
  offset: Vector3; // from the parent, at rest
  dof: [string, Vector3][]; // outermost first
  limits: Record<string, [number, number]>;
  ease?: { of: number; share: number };
}
export interface World { rotation: Quaternion[]; position: Vector3[] }

const { degToRad, radToDeg, clamp } = MathUtils;
const NONE = new Quaternion();
const step = new Quaternion();
export const vec = (a: readonly number[]) => new Vector3(a[0], a[1], a[2]);

export class Rig {
  readonly joints: Joint[];
  readonly chains: Record<string, string[]>;
  private readonly index: Map<string, number>;
  private readonly rhythm: RigData['rhythm'];
  private readonly arms: { arm: number; blade: number; bone: Vector3 }[];
  private readonly collars: { collar: number; blade: number; point: Vector3 }[];

  constructor(data: RigData) {
    this.chains = data.chains;
    this.index = new Map(data.joints.map((j, i) => [j.name, i]));
    const rest = data.joints.map((j) => vec(j.position));
    this.joints = data.joints.map((j, i) => {
      const parent = j.parent === null ? -1 : this.at(j.parent);
      const own = rest[i]!;
      return {
        name: j.name, parent, rest: own, offset: parent < 0 ? own.clone() : own.clone().sub(rest[parent]!),
        dof: Object.entries(j.dof).map(([n, a]): [string, Vector3] => [n, vec(a).normalize()]),
        limits: Object.fromEntries(Object.entries(j.limits).map(([n, l]) => [n, [l[0]!, l[1]!]])),
        ...(j.ease && { ease: { of: this.at(j.ease.of), share: j.ease.share } }),
      };
    });
    this.rhythm = data.rhythm;
    this.arms = SIDES.map((s) => ({
      arm: this.at('upper_arm' + s), blade: this.at('scapula' + s),
      bone: this.joint('forearm' + s).rest.clone().sub(this.joint('upper_arm' + s).rest).normalize(),
    }));
    this.collars = SIDES.map((s) => {
      const point = vec(data.collar);
      if (s === '_l') point.x *= -1;
      return { collar: this.at('clavicle' + s), blade: this.at('scapula' + s), point };
    });
  }

  has(name: string): boolean { return this.index.has(name); }
  at(name: string): number {
    const i = this.index.get(name);
    if (i === undefined) throw new Error(`no joint called ${name}`);
    return i;
  }
  joint(name: string): Joint { return this.joints[this.at(name)]!; }

  /** Rotation of one joint: its named rotations multiplied, outermost first. */
  compose(joint: Joint, angles: Record<string, number> = {}): Quaternion {
    const out = new Quaternion();
    for (const [name, axis] of joint.dof) {
      const a = angles[name];
      if (a) out.multiply(step.setFromAxisAngle(axis, degToRad(a)));
    }
    return out;
  }

  /** Local rotation of every joint for a pose. */
  solve(angles: Angles): Quaternion[] {
    const q = this.joints.map((j) => this.compose(j, angles[j.name]));
    // a raised arm turns the shoulder blade with it and keeps its own direction
    for (const { arm, blade } of this.arms) {
      const joint = this.joints[blade]!, own = angles[joint.name];
      const turned = this.compose(joint, { ...own, upward: (own?.['upward'] ?? 0) + this.bladeTurn(arm, q[arm]!) });
      q[blade] = turned;
      q[arm]!.premultiply(turned.clone().invert());
    }
    for (const { collar, blade, point } of this.collars) {
      const pivot = this.joints[blade]!.rest, origin = this.joints[collar]!.rest;
      const moved = point.clone().sub(pivot).applyQuaternion(q[blade]!).add(pivot).sub(origin).normalize();
      q[collar]!.setFromUnitVectors(point.clone().sub(origin).normalize(), moved);
    }
    this.easeAll(q);
    return q;
  }

  /** In-between joints carry a share of the joint they belong to. */
  easeAll(q: Quaternion[]): void {
    this.joints.forEach((j, i) => { if (j.ease) q[i]!.slerpQuaternions(NONE, q[j.ease.of]!, j.ease.share); });
  }

  /** Degrees an arm turned by `rotation` turns its shoulder blade up. */
  bladeTurn(arm: number, rotation: Quaternion): number {
    const { from, share, limit } = this.rhythm;
    const part = (d: number) => clamp((d - from) * share, 0, limit);
    const { bone } = this.arms.find((a) => a.arm === arm)!;
    const now = bone.clone().applyQuaternion(rotation);
    return part(radToDeg(Math.acos(clamp(bone.dot(now), -1, 1)))) - 2 * part(radToDeg(Math.asin(clamp(-now.z, 0, 1))));
  }

  /** World rotation and position of every joint. */
  world(q: Quaternion[], root: Vector3): World {
    const rotation: Quaternion[] = [], position: Vector3[] = [];
    this.joints.forEach((j, i) => {
      const up = rotation[j.parent], from = position[j.parent];
      rotation.push(up ? up.clone().multiply(q[i]!) : q[i]!.clone());
      position.push(up && from ? j.offset.clone().applyQuaternion(up).add(from) : j.offset.clone().add(root));
    });
    return { rotation, position };
  }
}
