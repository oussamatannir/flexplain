// A movement is data: where the hips are, how the trunk is bent, and where hands and feet are held, at key moments.
// This file turns it into one pose for any moment. No scene objects here, so the checks can run without a browser.
//
// Room: metres, floor at y = 0, +z ahead of the standing figure, +x its left. Degrees everywhere. In the lists under
// `at` the first number of a place is the distance out from the middle, so one list serves both sides.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { type Aim, reach } from './reach.ts';
import { type Angles, type Rig, type Side, SIDES, type Vec3, type World } from './rig.ts';

export type Hand = 'hand_r' | 'hand_l';
export type Prop =
  | { kind: 'barbell'; at: 'back' | 'hands' }
  /** `both`: one dumbbell upright, held under its upper head by both hands. */
  | { kind: 'dumbbell'; at: Hand | 'both' }
  /** The seat ends at `z`, where the back rest begins; `turn` 0 raises the back towards +z, 180 towards -z. */
  | { kind: 'bench'; x?: number; z: number; seat: number; incline: number; turn: number }
  | { kind: 'pull-up-bar'; y: number; z: number };

/** What holds a limb in place, with its numbers. */
export type HoldKind =
  | 'sole' // out, height of the ball of the foot, ahead, toe-out, heel lift
  | 'knee' // out, y, z, turn: the front of the knee rests here, the shin points back, turned out by `turn`
  | 'grip' // out, y, z, turn, pitch: middle of the closed hand; the little finger points out (0), back (90) or in (180)
  | 'palm' // out, y, z, turn, slope: open hand on a surface, fingers ahead, turned out, surface rising ahead by `slope`
  | 'near' // out, up, ahead, turn, pitch: as `grip`, but with an open hand and counted from the hips in the frame of
  //          the upper body, so the hand goes where the chest goes; then, if wanted, where the palm looks (out, up, ahead)
  | 'forearm'; // out, y, z, turn: the elbow lies here, the forearm points ahead, turned out
/** `elbow`: where the elbow should point (out, y, z). `dumbbell`: middle of the one held by both hands (up, ahead, tilt),
 *  counted like `near`. */
type AtName = HoldKind | `${HoldKind}${Side}` | 'elbow' | `elbow${Side}` | 'dumbbell';

export interface Key {
  time: number;
  /** Start from everything another key says, by its place in the list. */
  like?: number;
  /** Middle between the hip joints. Upright and standing it is at [0, 0.8857, 0.079]. */
  hips?: Vec3;
  /** Lean of the pelvis: 90 lies on the front, -90 on the back. */
  pitch?: number; roll?: number; yaw?: number;
  /** Joint rotations. A name without side means both; `spine` and `neck` mean each joint of the chain. */
  angles?: Record<string, Record<string, number>>;
  at?: Partial<Record<AtName, number[]>>;
}
export interface Movement {
  id: string;
  duration: number;
  /** The hardest moment, for still pictures and reduced motion. */
  still: number;
  /** Best view, as the turn of the camera round the figure. */
  turn: number;
  props?: Prop[];
  keys: Key[];
}

export interface Placed { position: Vector3; rotation: Quaternion }
/** How far a held place is from where it should be: metres and degrees. */
export interface Miss { name: string; side: Side; off: number; turned: number; point: Vector3 }
export interface Pose { q: Quaternion[]; angles: Angles; root: Vector3; hips: Vector3; world: World; props: Placed[]; misses: Miss[] }
export interface Plan { movement: Movement; tracks: Map<string, Track>; holds: { kind: HoldKind; side: Side }[] }

// Places on the body, right side: from the rig's metadata, in the frame of the joint named with each.
export const PALM = new Vector3(-0.023, -0.065, 0.041); // hand: middle of a bar in the closed hand
export const PALM_ALONG = new Vector3(0.971254, 0.229864, 0.06188); // hand: along that bar, to the little finger
const HAND_BACK = new Vector3(-0.161988, -0.259981, -0.95193); // hand: out of its back
export const FLAT_PALM = new Vector3(-0.0015, -0.0361, 0.0323); // hand: middle of the open palm
const HEEL = new Vector3(0.0056, -0.0592, -0.0243); // foot: under the heel
const BALL = new Vector3(0, -0.014, 0); // toes: under the ball of the foot
export const KNEE = new Vector3(0, -0.0034, 0.044); // shin: front of the knee
const RACK = new Vector3(0, 1.355, -0.0145); // spine_05, in the rest pose: a high bar on the shelf of the traps
export const ELBOW = new Vector3(0.004, -0.012, -0.03); // forearm: point of the elbow
export const HANDLE = 0.105; // from the middle of a dumbbell to the middle of its head

const FINGERS = ['index', 'middle', 'ring', 'little'];
const GRIP: Record<string, number[]> = { index: [65, 75, 20], middle: [75, 95, 15], ring: [80, 80, 20], little: [72, 65, 40] };
const CUP: Record<string, number[]> = { index: [30, 30, 15], middle: [32, 32, 15], ring: [34, 32, 15], little: [36, 32, 15] };
const THUMB: Angles = { thumb_01: { flexion: -13, abduction: 15, rotation: 11 }, thumb_02: { flexion: 9 }, thumb_03: { flexion: 53 } };

const LEG = ['thigh', 'shin', 'foot'], ARM = ['upper_arm', 'forearm', 'radius', 'hand'];
const LIMB: Record<HoldKind, string[]> = { sole: LEG, knee: LEG.slice(0, 2), grip: ARM, palm: ARM, near: ARM, forearm: ARM.slice(0, 2) };
const LEG_KINDS: HoldKind[] = ['sole', 'knee'];
/** What a radian of a held direction counts beside a metre, and how weakly an elbow or knee is asked to point somewhere. */
const DIRECTION = 0.3, POINTING = 0.04;
/** A bar may lie a little across the palm when the wrist cannot bend further to the side. */
const LYING = 0.06;

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const { degToRad, radToDeg, euclideanModulo } = MathUtils;
const cos = (d: number) => Math.cos(degToRad(d)), sin = (d: number) => Math.sin(degToRad(d));
const out = (side: Side) => (side === '_l' ? 1 : -1);
export const mirror = (v: Vector3, side: Side) => (side === '_l' ? new Vector3(-v.x, v.y, v.z) : v.clone());
export const pointOn = (w: World, joint: number, local: Vector3) => local.clone().applyQuaternion(w.rotation[joint]!).add(w.position[joint]!);
const directionOn = (w: World, joint: number, local: Vector3) => local.clone().applyQuaternion(w.rotation[joint]!);

// ---- numbers over time

interface Track { values: number[]; slopes: number[] }

/** One smooth curve per number through all keys, round the loop. It never passes a key's value, so angles inside the
 *  limits at the keys stay inside between them. What a key leaves out keeps the value of the key before. */
export function plan(rig: Rig, movement: Movement): Plan {
  const { keys, duration, id } = movement, n = keys.length;
  const values = new Map<string, number[]>();
  const set = (name: string, k: number, v: number) => {
    let list = values.get(name);
    if (!list) values.set(name, (list = new Array<number>(n).fill(NaN)));
    list[k] = v;
  };
  const holds: Plan['holds'] = [];
  keys.forEach((key, k) => {
    if (key.like !== undefined) for (const list of values.values()) list[k] = filled(list, key.like);
    key.hips?.forEach((v, c) => set(`hips.${c}`, k, v));
    for (const turn of ['pitch', 'roll', 'yaw'] as const) if (key[turn] !== undefined) set(turn, k, key[turn]);
    for (const [name, dofs] of Object.entries(key.angles ?? {})) {
      for (const joint of rig.chains[name] ?? (rig.has(name) ? [name] : SIDES.map((s) => name + s))) {
        for (const [dof, v] of Object.entries(dofs)) {
          if (!rig.joint(joint).dof.some(([d]) => d === dof)) throw new Error(`${id}: no rotation ${joint}.${dof}`);
          set(`angle.${joint}.${dof}`, k, v);
        }
      }
    }
    for (const [name, list] of Object.entries(key.at ?? {})) {
      if (name === 'dumbbell') { list.forEach((v, c) => set(`dumbbell.${c}`, k, v)); continue; }
      const own = /^(.*)(_[rl])$/.exec(name), kind = own?.[1] ?? name;
      if (kind !== 'elbow' && !(kind in LIMB)) throw new Error(`${id}: unknown hold ${name}`);
      for (const side of own ? [own[2] as Side] : SIDES) {
        if (kind !== 'elbow' && !holds.some((h) => h.kind === kind && h.side === side)) {
          if (k) throw new Error(`${id}: ${name} has to be held from the first key on`);
          holds.push({ kind: kind as HoldKind, side });
        }
        list.forEach((v, c) => set(`${kind}${side}.${c}`, k, v));
      }
    }
  });
  const gap = keys.map((key, k) => (keys[k + 1]?.time ?? keys[0]!.time + duration) - key.time);
  const tracks = new Map<string, Track>();
  for (const [name, list] of values) {
    const v = list.map((_, k) => filled(list, k));
    const rise = v.map((a, k) => (v[(k + 1) % n]! - a) / gap[k]!);
    const slopes = v.map((_, k) => { // Fritsch-Carlson: flat at a turning point, else a weighted harmonic mean
      const p = (k + n - 1) % n, a = rise[p]!, b = rise[k]!, h = gap[p]!, g = gap[k]!;
      return a * b <= 0 ? 0 : (3 * (h + g)) / ((2 * g + h) / a + (g + 2 * h) / b);
    });
    tracks.set(name, { values: v, slopes });
  }
  return { movement, tracks, holds };
}
/** The value at a key, or at the nearest key before it that says one. */
function filled(list: number[], k: number): number {
  while (k > 0 && Number.isNaN(list[k])) k--;
  const v = list[k]!;
  return Number.isNaN(v) ? 0 : v;
}

function sampler(p: Plan, seconds: number): (name: string) => number | undefined {
  const { duration, keys } = p.movement, n = keys.length, t0 = keys[0]!.time;
  const t = euclideanModulo(seconds - t0, duration) + t0;
  let k = n - 1;
  while (keys[k]!.time > t) k--;
  const next = (k + 1) % n, h = (next ? keys[next]!.time : t0 + duration) - keys[k]!.time, s = (t - keys[k]!.time) / h;
  return (name) => {
    const track = p.tracks.get(name);
    if (!track) return undefined;
    const { values: v, slopes: m } = track;
    return v[k]! * (1 + 2 * s) * (1 - s) ** 2 + v[next]! * s * s * (3 - 2 * s)
      + h * (m[k]! * s * (1 - s) ** 2 + m[next]! * s * s * (s - 1));
  };
}

// ---- one moment

/** Closes the hands that hold something and lays flat those that lean on something, unless the data says otherwise. */
function addHands(p: Plan, angles: Angles) {
  for (const side of SIDES) {
    const kind = p.holds.find((h) => h.side === side && !LEG_KINDS.includes(h.kind))?.kind;
    const grips = kind === 'grip' || p.movement.props?.some((q) => q.kind === 'dumbbell' && q.at === 'hand' + side);
    const put = (joint: string, a: Record<string, number>) => { angles[joint + side] ??= { ...a }; };
    for (const f of FINGERS) for (const i of [0, 1, 2]) {
      const bend = grips ? GRIP[f]![i]! : kind === 'near' ? CUP[f]![i]! : kind === 'palm' || kind === 'forearm' ? (i ? 0 : -7) : [12, 18, 10][i]!;
      put(`${f}_0${i + 1}`, { flexion: bend });
    }
    if (grips) for (const [joint, a] of Object.entries(THUMB)) put(joint, a);
  }
}

/** A bar resting on the back moves with the upper spine. */
function barOnBack(rig: Rig, world: World): Placed {
  const back = rig.at('spine_05');
  return { position: pointOn(world, back, RACK.clone().sub(rig.joints[back]!.rest)), rotation: world.rotation[back]!.clone() };
}

/** The place of the hips as the upper spine sees it: what is counted from here moves with the chest. */
function chest(rig: Rig, world: World): Placed {
  const back = rig.at('spine_05'), hips = rig.joint('thigh_r').rest.clone().setX(0);
  return { position: pointOn(world, back, hips.sub(rig.joints[back]!.rest)), rotation: world.rotation[back]!.clone() };
}

/** The sole laid level, as at rest, for the right foot: heel and ball on the floor. Returned with its own toe-out. */
let level: { turn: Quaternion; toeOut: number } | null = null;
function levelFoot(rig: Rig) {
  if (level) return level;
  const heel = rig.joint('foot_r').rest.clone().add(HEEL), ball = rig.joint('toes_r').rest.clone().add(BALL);
  const along = ball.sub(heel);
  const turn = new Quaternion().setFromUnitVectors(along.clone().normalize(), along.clone().setY(0).normalize());
  return (level = { turn, toeOut: radToDeg(Math.atan2(-along.x, along.z)) });
}

/** The numbers of one hold as a target for its limb. */
function aimOf(rig: Rig, kind: HoldKind, side: Side, at: (i: number) => number, from: Placed | null): Aim {
  const s = out(side), limb = LIMB[kind].map((n) => n + side);
  const target = new Vector3(s * at(0), at(1), at(2));
  /** Level direction, `turn` degrees out from straight ahead. */
  const ahead = (turn: number) => new Vector3(s * sin(turn), 0, cos(turn));
  const aim: Aim = { limb, point: new Vector3(), target, keep: [], weight: DIRECTION };
  if (kind === 'sole') {
    const { turn, toeOut } = levelFoot(rig);
    const flat = side === '_l' ? new Quaternion(turn.x, -turn.y, -turn.z, turn.w) : turn;
    const toes = rig.joint('toes' + side), axis = toes.dof[0]![1];
    const foot = new Quaternion().setFromAxisAngle(Y, degToRad(s * (at(3) - toeOut))).multiply(flat)
      .multiply(new Quaternion().setFromAxisAngle(axis, degToRad(-at(4))));
    // the ball of the foot does not move when the heel lifts: it belongs to the toes, which stay level
    const ball = mirror(BALL, side).applyQuaternion(new Quaternion().setFromAxisAngle(axis, degToRad(at(4)))).add(toes.offset);
    aim.point = ball;
    aim.keep = [X, Y].map((v) => [v.clone(), v.clone().applyQuaternion(foot)]);
    aim.pole = ahead(at(3)).add(Y);
  } else if (kind === 'knee') {
    aim.point = KNEE.clone();
    aim.keep = [[Y.clone(), ahead(-at(3)).setY(0.02).normalize()]];
  } else if (kind === 'forearm') {
    aim.point = mirror(ELBOW, side);
    const wrist = rig.joint('hand' + side).rest.clone().sub(rig.joint('forearm' + side).rest).normalize();
    aim.keep = [[wrist, ahead(at(3)).setY(at(4)).normalize()]];
  } else if (kind === 'palm') {
    const slope = new Quaternion().setFromAxisAngle(X, degToRad(-at(4)));
    const back = mirror(HAND_BACK, side), across = X.clone().projectOnPlane(back).normalize();
    aim.point = mirror(FLAT_PALM, side);
    aim.keep = [[back, Y.clone().applyQuaternion(slope)], [across, new Vector3(-cos(at(3)), 0, s * sin(at(3))).applyQuaternion(slope)]];
  } else {
    const [turn, pitch] = [at(3), at(4)];
    const along = new Vector3(s * cos(turn) * cos(pitch), sin(pitch), -sin(turn) * cos(pitch));
    if (from) { target.applyQuaternion(from.rotation).add(from.position); along.applyQuaternion(from.rotation); }
    aim.point = mirror(PALM, side);
    aim.weight = LYING;
    aim.keep = [[mirror(PALM_ALONG, side), along]];
    const looks = new Vector3(s * at(5), at(6), at(7));
    if (kind === 'near' && looks.length() > 0.1) {
      aim.weight = DIRECTION;
      if (from) looks.applyQuaternion(from.rotation);
      aim.keep.push([mirror(HAND_BACK, side), looks.projectOnPlane(along).normalize().negate()]);
    }
  }
  return aim;
}

export function poseAt(rig: Rig, p: Plan, seconds: number): Pose {
  const at = sampler(p, seconds), props = p.movement.props ?? [];
  const angles: Angles = {};
  for (const name of p.tracks.keys()) {
    const [what, joint, dof] = name.split('.') as [string, string, string];
    if (what === 'angle') (angles[joint] ??= {})[dof] = at(name)!;
  }
  angles['root'] = { flexion: at('pitch') ?? 0, side_bend: at('roll') ?? 0, rotation: at('yaw') ?? 0 };
  addHands(p, angles);
  const number = (name: string) => (i: number) => at(`${name}.${i}`) ?? 0;
  for (const { kind, side } of p.holds) if (kind === 'sole') angles['toes' + side] = { extension: number('sole' + side)(4) };

  const hips = new Vector3(at('hips.0') ?? 0, at('hips.1') ?? 0, at('hips.2') ?? 0);
  const centre = rig.joint('thigh_r').rest.clone().setX(0);
  const onBack = props.some((q) => q.kind === 'barbell' && q.at === 'back');
  let q: Quaternion[] = [], world: World = { rotation: [], position: [] }, root = new Vector3(), bar: Placed | null = null;
  let aims: { kind: HoldKind; side: Side; aim: Aim }[] = [];
  // twice: the shoulder blade turns with the arm, and where the arm ends up is known only after the first time
  for (let pass = 0; pass < 2; pass++) {
    q = rig.solve(angles);
    root = hips.clone().sub(centre.clone().applyQuaternion(q[0]!));
    world = rig.world(q, root);
    bar = onBack ? barOnBack(rig, world) : null;
    const trunk = chest(rig, world);
    aims = p.holds.map(({ kind, side }) => ({ kind, side, aim: aimOf(rig, kind, side, number(kind + side), kind === 'near' ? trunk : bar) }));
    for (const { kind, side, aim } of aims) {
      if (!LEG_KINDS.includes(kind) && p.tracks.has(`elbow${side}.0`)) {
        const e = number('elbow' + side);
        aim.pole = new Vector3(out(side) * e(0), e(1), e(2));
      }
      aim.poleWeight = POINTING;
      reach(rig, q, angles, world, aim);
    }
  }
  rig.easeAll(q);
  world = rig.world(q, root);

  const misses = aims.map(({ kind, side, aim }): Miss => {
    const joint = rig.at(aim.limb.at(-1)!), point = pointOn(world, joint, aim.point);
    const turned = Math.max(...aim.keep.map(([local, goal]) => directionOn(world, joint, local).angleTo(goal)));
    return { name: kind, side, off: point.distanceTo(aim.target), turned: radToDeg(turned), point };
  });
  const palm = (side: Side) => pointOn(world, rig.at('hand' + side), mirror(PALM, side));
  const placed = props.map((prop): Placed => {
    if (prop.kind === 'barbell') {
      if (bar) return bar;
      const r = palm('_r'), l = palm('_l');
      return { position: r.clone().add(l).multiplyScalar(0.5), rotation: new Quaternion().setFromUnitVectors(X, l.sub(r).normalize()) };
    }
    if (prop.kind === 'dumbbell') {
      if (prop.at === 'both') {
        const d = number('dumbbell'), tilt = new Quaternion().setFromAxisAngle(X, degToRad(d(2)));
        const from = chest(rig, world), upright = new Quaternion().setFromAxisAngle(Z, Math.PI / 2);
        return { position: new Vector3(0, d(0), d(1)).applyQuaternion(from.rotation).add(from.position), rotation: from.rotation.multiply(tilt).multiply(upright) };
      }
      const side = prop.at.slice(-2) as Side, hand = rig.at(prop.at);
      return { position: palm(side), rotation: new Quaternion().setFromUnitVectors(X, directionOn(world, hand, mirror(PALM_ALONG, side)).multiplyScalar(-out(side))) };
    }
    if (prop.kind === 'bench') return { position: new Vector3(prop.x ?? 0, 0, prop.z), rotation: new Quaternion().setFromAxisAngle(Y, degToRad(prop.turn)) };
    return { position: new Vector3(0, prop.y, prop.z), rotation: new Quaternion() };
  });
  return { q, angles, root, hips, world, props: placed, misses };
}
