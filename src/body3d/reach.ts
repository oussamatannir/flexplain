// Bends a leg or an arm so that its foot, knee or hand is where it is held: the limb takes the angles nearest to the
// written ones that meet the contact, each inside its joint limit. Same idea as `reach` in human-muscle-rig (see
// rig.ts for the notice), written as damped least-squares steps.
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { Angles, Rig, World } from './rig.ts';

/** What the end joint of a limb must meet: a point on a point, and directions that keep a world direction. */
export interface Aim {
  limb: string[]; // joints from hip or shoulder to the held one
  point: Vector3; target: Vector3; // in the end joint's frame, in the world
  keep: [Vector3, Vector3][]; // the same for directions
  /** What a radian of a direction counts beside a metre of the point. */
  weight: number;
  /** Where the elbow or knee should point, off the line from the first joint to the target. A weak wish. */
  pole?: Vector3;
  poleWeight?: number;
}

const STEPS = 80, LONGEST = 0.35;
/** How weakly a rotation keeps to the written angle. The wrist most: what holds a bar can roll round it, and should not. */
const pullOf = (joint: string) => (joint.startsWith('hand') ? 1e-4 : 1e-6);
/** An elbow that carries weight stays just short of locked. */
const ELBOW_LEAST = 2;
const { degToRad, radToDeg, clamp } = MathUtils;
const turnBy = new Quaternion();

/** Changes `q` and `angles` in place. */
export function reach(rig: Rig, q: Quaternion[], angles: Angles, world: World, aim: Aim): void {
  const joints = aim.limb.map((n) => rig.at(n));
  const first = joints[0]!, parent = rig.joints[first]!.parent;
  // the shoulder blade turned the arm with it; the arm's own angles are read without that turn
  const isArm = aim.limb[0]!.startsWith('upper_arm');
  const carried = isArm ? q[parent]!.clone().invert() : new Quaternion();
  const base = world.rotation[parent]!.clone().multiply(carried);
  const origin = world.position[first]!;

  const names = joints.flatMap((j) => rig.joints[j]!.dof.map(([dof]) => ({ joint: rig.joints[j]!, dof })));
  const low = names.map(({ joint, dof }) => degToRad(joint.name.startsWith('forearm') ? ELBOW_LEAST : joint.limits[dof]![0]));
  const pull = names.map(({ joint }) => pullOf(joint.name));
  const high = names.map(({ joint, dof }) => degToRad(joint.limits[dof]![1]));
  const written = names.map(({ joint, dof }, i) => clamp(degToRad(angles[joint.name]?.[dof] ?? 0), low[i]!, high[i]!));
  let theta = [...written];
  // a straight knee does not twist: the shin's turn opens up with the bend, full from 90 degrees
  const knee = names.findIndex(({ joint, dof }) => joint.name.startsWith('shin') && dof === 'flexion');
  const shinTurn = [low[knee + 1] ?? 0, high[knee + 1] ?? 0] as const;

  // a knee belongs in the plane of limb and pole, an elbow on the pole's side of the line from shoulder to hand
  const straight = aim.target.clone().sub(origin), middleAt = new Vector3(), wish = middleAt.clone(), wishes: Vector3[] = [];
  if (aim.pole && joints[1] !== undefined) {
    const across = straight.clone().cross(aim.pole);
    if (!isArm) { wish.copy(origin); if (across.length() > 1e-3) wishes.push(across.normalize()); } else {
      const upper = rig.joints[joints[1]]!.offset.length(), d = Math.max(0.05, straight.length()), end = rig.joints[joints.at(-1)!]!;
      const lower = end.rest.clone().add(aim.point).distanceTo(rig.joints[joints[1]]!.rest);
      const along = clamp((upper ** 2 - lower ** 2 + d * d) / (2 * d), -upper, upper);
      wish.copy(straight).normalize();
      const side = aim.pole.clone().projectOnPlane(wish).normalize();
      wish.multiplyScalar(along).addScaledVector(side, Math.sqrt(Math.max(0, upper ** 2 - along ** 2))).add(origin);
      wishes.push(new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1));
    }
  }

  const turn = new Quaternion(), at = new Vector3(), arm = new Vector3();
  /** Everything still open at these angles, and how each angle would change it. */
  const look = (theta: number[]) => {
    // forward along the limb, noting where each rotation's axis lies
    turn.copy(base); at.copy(origin);
    const axes: Vector3[] = [], centres: Vector3[] = [];
    for (const j of joints) {
      const joint = rig.joints[j]!;
      if (j !== first) at.add(arm.copy(joint.offset).applyQuaternion(turn));
      const centre = at.clone();
      if (j === joints[1]) middleAt.copy(at);
      for (const [, axis] of joint.dof) {
        const angle = theta[axes.length]!;
        axes.push(axis.clone().applyQuaternion(turn)); centres.push(centre);
        turn.multiply(turnBy.setFromAxisAngle(axis, angle));
      }
    }
    const rows: number[][] = [], miss: number[] = [];
    const add = (error: Vector3, columns: Vector3[], w: number) => {
      for (const c of ['x', 'y', 'z'] as const) { miss.push(-error[c] * w); rows.push(columns.map((v) => v[c] * w)); }
    };
    const p = aim.point.clone().applyQuaternion(turn).add(at);
    add(p.clone().sub(aim.target), axes.map((a, i) => a.clone().cross(arm.copy(p).sub(centres[i]!))), 1);
    for (const [local, goal] of aim.keep) {
      const now = local.clone().applyQuaternion(turn);
      add(now.clone().sub(goal), axes.map((a) => a.clone().cross(now)), aim.weight);
    }
    for (const way of wishes) {
      const w = aim.poleWeight ?? 0, own = rig.joints[first]!.dof.length;
      miss.push(-middleAt.clone().sub(wish).dot(way) * w);
      rows.push(axes.map((a, i) => (i < own ? a.clone().cross(arm.copy(middleAt).sub(centres[i]!)).dot(way) * w : 0)));
    }
    const cost = miss.reduce((s, v) => s + v * v, 0) + theta.reduce((s, t, i) => s + pull[i]! * (t - written[i]!) ** 2, 0);
    return { rows, miss, cost };
  };
  const inside = (theta: number[]) => {
    if (knee >= 0) {
      const share = clamp(clamp(theta[knee]!, low[knee]!, high[knee]!) / (Math.PI / 2), 0, 1);
      low[knee + 1] = shinTurn[0] * share; high[knee + 1] = shinTurn[1] * share;
    }
    return theta.map((t, i) => clamp(t, low[i]!, high[i]!));
  };
  // steps that make things worse are taken back and tried again shorter
  let now = look((theta = inside(theta))), damp = 1e-5;
  for (let s = 0; s < STEPS; s++) {
    const move = boundedStep(now.rows, now.miss, theta.map((t, i) => written[i]! - t), theta.map((t, i) => low[i]! - t), theta.map((t, i) => high[i]! - t), pull, damp);
    const longest = Math.max(...move.map(Math.abs)), share = Math.min(1, LONGEST / longest);
    const tried = inside(theta.map((t, i) => t + share * move[i]!)), then = look(tried);
    if (then.cost <= now.cost) { theta = tried; now = then; damp = Math.max(1e-9, damp * 0.15); } else {
      damp *= 8;
      if (damp > 1e3) break;
    }
    if (longest < 2e-5) break; // about a hundredth of a millimetre at the hand
  }
  inside(theta);

  names.forEach(({ joint, dof }, i) => { (angles[joint.name] ??= {})[dof] = radToDeg(theta[i]!); });
  for (const j of joints) q[j] = rig.compose(rig.joints[j]!, angles[rig.joints[j]!.name]);
  if (isArm) q[first]!.premultiply(carried);
}

/** Least squares for `rows x = miss` with a very weak pull to `toward`, held back by `damp`; an entry past its bound
 *  stays on it. */
function boundedStep(rows: number[][], miss: number[], toward: number[], low: number[], high: number[], pull: number[], damp: number): number[] {
  const n = toward.length, x = new Array<number>(n).fill(0), free = new Set(x.keys());
  while (free.size) {
    const cols = [...free];
    const left = miss.map((m, r) => m - x.reduce((s, v, c) => (free.has(c) ? s : s + rows[r]![c]! * v), 0));
    const A = cols.map((a) => cols.map((b) => rows.reduce((s, row) => s + row[a]! * row[b]!, a === b ? pull[a]! + damp : 0)));
    const g = cols.map((a) => rows.reduce((s, row, r) => s + row[a]! * left[r]!, pull[a]! * toward[a]!));
    const y = solve(A, g);
    cols.forEach((c, i) => { x[c] = y[i]!; });
    const out = cols.filter((c) => x[c]! < low[c]! - 1e-9 || x[c]! > high[c]! + 1e-9);
    if (!out.length) break;
    for (const c of out) { x[c] = clamp(x[c]!, low[c]!, high[c]!); free.delete(c); }
  }
  return x;
}

/** Gaussian elimination; A is symmetric and positive definite, so no pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  for (let c = 0; c < n; c++) for (let r = c + 1; r < n; r++) {
    const from = A[c]!, to = A[r]!, f = to[c]! / from[c]!;
    for (let k = c; k < n; k++) to[k] = to[k]! - f * from[k]!;
    b[r] = b[r]! - f * b[c]!;
  }
  for (let r = n - 1; r >= 0; r--) {
    const row = A[r]!;
    let v = b[r]!;
    for (let k = r + 1; k < n; k++) v -= row[k]! * b[k]!;
    b[r] = v / row[r]!;
  }
  return b;
}
