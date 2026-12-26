// Measures every movement over its whole loop, on the body's own surface. Usage: node check.mjs [id ...]
// Conditions for all: held places stay within 1.5 cm, every joint inside its limit, nothing deeper than 1.5 cm in the
// floor, no sudden jumps, body and load in balance over the feet. Then the conditions of the single movement.
import fs from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mirror, PALM, plan, pointOn, poseAt } from '../movement.ts';
import { BAR_RADIUS, HEAD, PAD, PLATES } from '../props.ts';
import { Rig } from '../rig.ts';
import { RULES } from './rules.mjs';

const here = (p) => new URL(p, import.meta.url), data = JSON.parse(fs.readFileSync(here('../male.json')));
const rig = new Rig(data), SAMPLES = 120, DEG = 180 / Math.PI, X = new Vector3(1, 0, 0);

// ---- the body's surface, posed like the graphics chip does it
globalThis.self = globalThis; globalThis.ProgressEvent ??= class {};
const warn = console.error; console.error = () => {}; // Node cannot decode the picture inside the file; it is not used
const file = fs.readFileSync(here('../../../public/body/male.glb'));
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
console.error = warn;
gltf.scene.updateMatrixWorld(true);
const skin = [];
gltf.scene.traverse((o) => {
  if (!o.isSkinnedMesh) return;
  const { skinIndex, skinWeight, position } = o.geometry.attributes;
  for (let i = 0; i < position.count; i += 2) { // every second point is enough
    const rest = o.getVertexPosition(i, new Vector3()).applyMatrix4(o.matrixWorld);
    const parts = [0, 1, 2, 3].map((c) => ({ j: rig.at(o.skeleton.bones[skinIndex.getComponent(i, c)].name), w: skinWeight.getComponent(i, c) })).filter((p) => p.w);
    skin.push({ rest, parts, main: rig.joints[parts.reduce((a, b) => (b.w > a.w ? b : a)).j].name });
  }
});
const m = new Vector3();
const surface = (world) => skin.map(({ rest, parts, main }) => {
  const p = new Vector3(); let sum = 0;
  for (const { j, w } of parts) { sum += w; p.addScaledVector(m.copy(rest).sub(rig.joints[j].rest).applyQuaternion(world.rotation[j]).add(world.position[j]), w); }
  return { p: p.divideScalar(sum), main };
});

// share of body weight between two joints (common textbook shares), for the balance check
const MASS = [['pelvis', 'spine_03', .26], ['spine_03', 'neck_01', .237], ['neck_02', 'head', .081],
  ...['_r', '_l'].flatMap((s) => [['upper_arm' + s, 'forearm' + s, .028], ['forearm' + s, 'hand' + s, .016], ['hand' + s, 'middle_01' + s, .006], ['thigh' + s, 'shin' + s, .1], ['shin' + s, 'foot' + s, .0465], ['foot' + s, 'toes' + s, .0145]])];
const LOAD = { barbell: 40 / 75, dumbbell: 12 / 75 }; // beside a body of 75 kg

export const tools = (poses, movement) => {
  const at = (pose, joint) => pose.world.position[rig.at(joint)];
  const middle = (pose, joint) => at(pose, joint + '_l').clone().add(at(pose, joint + '_r')).multiplyScalar(.5);
  const above = (a, b) => Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)) * DEG;
  const bend = (a, b, c) => 180 - a.clone().sub(b).angleTo(c.clone().sub(b)) * DEG; // 0 = straight
  const skins = new Map();
  return {
    rig, poses, movement, at, middle, above, bend, X,
    all: (f) => poses.map(f), lowest: (f) => Math.min(...poses.map(f)), highest: (f) => Math.max(...poses.map(f)),
    pick: (f) => poses.reduce((a, b) => (f(b) > f(a) ? b : a)), // the pose where f is largest
    palm: (pose, side) => pointOn(pose.world, rig.at('hand' + side), mirror(PALM, side)),
    skin: (pose) => { if (!skins.has(pose)) skins.set(pose, surface(pose.world)); return skins.get(pose); },
    trunk: (pose) => above(middle(pose, 'thigh'), middle(pose, 'upper_arm')),
    spineBend: (pose) => rig.chains.spine.reduce((s, j) => s + (pose.angles[j]?.flexion ?? 0), 0),
  };
};

const inRod = (q, x, half, radius) => Math.min(radius - Math.hypot(q.y, q.z), half - Math.abs(q.x - x));
const inBox = (q, w, y0, y1, z0, z1) => Math.min(w / 2 - Math.abs(q.x), q.y - y0, y1 - q.y, q.z - z0, z1 - q.z);
const isHand = (n) => /hand|index|middle|ring|little|thumb/.test(n);

function check(id, brief) {
  const movement = JSON.parse(fs.readFileSync(here(`../../content/movements/${id}.json`))), p = plan(rig, movement), t0 = movement.keys[0].time;
  const poses = Array.from({ length: SAMPLES }, (_, i) => poseAt(rig, p, t0 + (i / SAMPLES) * movement.duration));
  let good = true;
  const line = (ok, what, value) => { if (ok === false) good = false; if (!brief || ok === false) console.log(`  ${ok === undefined ? '    ' : ok ? 'pass' : 'FAIL'}  ${what}: ${value}`); };
  console.log(id);

  let worst = { off: 0, turned: 0 }, most = { turned: 0 };
  poses.forEach((q, i) => q.misses.forEach((h) => { const t = (i / SAMPLES) * movement.duration; if (h.off >= worst.off) worst = { ...h, t }; if (h.turned > most.turned) most = { ...h, t }; }));
  if (worst.name) line(worst.off <= .015 && most.turned <= 12, 'held places', `at most ${(worst.off * 100).toFixed(2)} cm off (${worst.name}${worst.side} at ${worst.t.toFixed(2)} s), turned at most ${most.turned.toFixed(1)} deg${most.name ? ` (${most.name}${most.side} at ${most.t.toFixed(2)} s)` : ''}`);

  let tight = { room: Infinity };
  for (const pose of poses) for (const joint of rig.joints) for (const [dof, [low, high]] of Object.entries(joint.limits)) {
    let v = pose.angles[joint.name]?.[dof] ?? 0;
    if (dof === 'upward') { const arm = 'upper_arm' + joint.name.slice(-2); v += rig.bladeTurn(rig.at(arm), rig.compose(rig.joint(arm), pose.angles[arm])); }
    const room = v === 0 ? Infinity : Math.min(v - low, high - v);
    if (room < tight.room) tight = { room, name: `${joint.name}.${dof}`, v, low, high };
  }
  line(tight.room >= -.05, 'joint limits, tightest', `${tight.name} at ${tight.v.toFixed(1)} within ${tight.low} to ${tight.high}`);

  let jump = { d: 0 };
  poses.forEach((q, i) => { const next = poses[(i + 1) % SAMPLES], dt = movement.duration / SAMPLES; q.q.forEach((a, j) => { const d = (a.angleTo(next.q[j]) * DEG) / dt; if (d > jump.d) jump = { d, j: rig.joints[j].name, t: i * dt }; }); });
  line(jump.d <= 420, 'fastest joint', `${jump.d.toFixed(0)} deg a second (${jump.j} at ${jump.t.toFixed(2)} s)`);

  const deepest = {}, note = (what, depth, main) => { if (depth > (deepest[what]?.depth ?? .004)) deepest[what] = { depth, main }; };
  for (let i = 0; i < SAMPLES; i += 10) for (const v of surface(poses[i].world)) {
    note('floor', -v.p.y, v.main);
    (movement.props ?? []).forEach((prop, k) => {
      const { position, rotation } = poses[i].props[k], q = v.p.clone().sub(position).applyQuaternion(rotation.clone().invert());
      if (prop.kind === 'barbell') { note(isHand(v.main) ? 'bar in the hands' : 'bar', inRod(q, 0, .66, BAR_RADIUS), v.main); for (const s of [-1, 1]) for (const e of PLATES.big) note('plates', inRod(q, s * e.x, e.width / 2, e.radius), v.main); }
      else if (prop.kind === 'dumbbell') for (const s of [-1, 1]) note(isHand(v.main) ? 'dumbbell heads in the hands' : 'dumbbell heads', inRod(q, s * HEAD.x, HEAD.width / 2, HEAD.radius * .93), v.main);
      else if (prop.kind === 'bench') {
        const back = q.clone().setY(q.y - prop.seat).applyQuaternion(new Quaternion().setFromAxisAngle(X, prop.incline / DEG));
        note('bench', Math.max(inBox(q, PAD.width, prop.seat - PAD.thickness, prop.seat, -PAD.seat, 0), inBox(back, PAD.width, -PAD.thickness, 0, .006, PAD.back)), v.main);
      } else if (prop.kind === 'pull-up-bar') note(isHand(v.main) ? 'bar in the hands' : 'bar', inRod(q, 0, .62, .016), v.main);
      else note('step', inBox(q, .5, 0, prop.height, -prop.depth / 2, prop.depth / 2), v.main);
    });
  }
  const limitOf = { floor: .015, bar: .02, plates: .005, 'dumbbell heads': .015, bench: .03, step: .015 };
  for (const [what, { depth, main }] of Object.entries(deepest)) line(limitOf[what] === undefined ? undefined : depth <= limitOf[what], `deepest in ${what}`, `${(depth * 1000).toFixed(0)} mm (${main})`);

  const soles = p.holds.filter((h) => h.kind === 'sole');
  if (soles.length && p.holds.every((h) => ['sole', 'grip', 'near'].includes(h.kind)) && !movement.props?.some((q) => ['bench', 'pull-up-bar', 'step'].includes(q.kind)) && Math.abs(movement.keys[0].pitch ?? 0) < 75 && id !== 'russian-twist') {
    let far = -Infinity, when = 0, value = '';
    poses.forEach((q, i) => {
      const c = new Vector3(); let sum = 0;
      for (const [a, b, w] of MASS) { c.addScaledVector(q.world.position[rig.at(a)].clone().add(q.world.position[rig.at(b)]), w / 2); sum += w; }
      (movement.props ?? []).forEach((prop, k) => { const w = LOAD[prop.kind]; c.addScaledVector(q.props[k].position, w); sum += w; });
      c.divideScalar(sum);
      const feet = soles.flatMap(({ side }) => [q.world.position[rig.at('foot' + side)].z - .05, q.world.position[rig.at('toes' + side)].z + .05]);
      const [back, front] = [Math.min(...feet), Math.max(...feet)], over = Math.max(back - c.z, c.z - front);
      if (over > far) { far = over; when = (i / SAMPLES) * movement.duration; value = `${((c.z - back) * 100).toFixed(1)} cm ahead of the heels of ${((front - back) * 100).toFixed(1)} cm, at ${when.toFixed(2)} s`; }
    });
    line(far <= 0, 'balance, furthest out', value);
  }
  for (const [what, ok, value] of RULES[id]?.(tools(poses, movement)) ?? []) line(ok, what, value);
  if (!RULES[id] && id !== 'stand') line(false, 'own conditions', 'none written yet');
  console.log(good ? '  all passed' : '  NOT PASSED');
  return good;
}

const args = process.argv.slice(2), brief = args.includes('--brief'), wanted = args.filter((a) => !a.startsWith('--'));
const ids = wanted.length ? wanted : fs.readdirSync(here('../../content/movements')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const failed = ids.filter((id) => !check(id, brief));
console.log(failed.length ? `\nnot passed: ${failed.join(', ')}` : `\nall ${ids.length} passed`);
process.exitCode = failed.length ? 1 : 0;
