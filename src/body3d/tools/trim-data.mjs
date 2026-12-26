// Cuts the rig's metadata down to what the app needs. Usage: node trim-data.mjs <human-muscle-rig.json> <motion.json> <out.json>
import fs from 'node:fs';
const [, , from, motion, to] = process.argv;
const meta = JSON.parse(fs.readFileSync(from)), examples = JSON.parse(fs.readFileSync(motion));
const group = (id) => [...new Set(meta.groups.find((g) => g.id === id).structures.map((s) => s.replace(/_[lr]$/, '')))];
// Our muscle names to the rig's. Where the app has one muscle and the rig several, the visible parts of one job go together.
const MUSCLES = {
  chest: ['pectoralis_major_clavicular', 'pectoralis_major_sternocostal', 'pectoralis_major_abdominal', 'pectoralis_minor'],
  shoulders: ['deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior'],
  triceps: ['triceps_long', 'triceps_lateral', 'triceps_medial', 'anconeus'],
  biceps: ['biceps_brachii_long', 'biceps_brachii_short', 'brachialis', 'coracobrachialis'],
  forearms: [...group('forearm_flexors'), ...group('forearm_extensors')],
  traps: ['trapezius_upper', 'levator_scapulae'],
  lats: ['latissimus_dorsi'],
  upper_back: ['rhomboids', 'teres_major', 'teres_minor', 'infraspinatus', 'trapezius_middle', 'trapezius_lower'],
  lower_back: ['erector_spinae', 'deep_spinal_muscles', 'thoracolumbar_fascia'],
  abs: ['rectus_abdominis'], obliques: ['external_oblique', 'internal_oblique'],
  glutes: ['gluteus_maximus'], hip_abductors: ['gluteus_medius', 'gluteus_minimus', 'tensor_fasciae_latae'],
  quads: group('quads'), hamstrings: group('hamstrings'), adductors: group('adductors'), calves: group('calves'),
};
const cells = {}, owner = new Map();
for (const [muscle, names] of Object.entries(MUSCLES)) {
  const found = meta.structures.filter((s) => names.includes(s.base));
  if (new Set(found.map((s) => s.base)).size !== names.length) throw new Error(`${muscle}: a structure is missing`);
  cells[muscle] = found.map((s) => s.cell); found.forEach((s) => owner.set(s.id, muscle));
}
// a patch shows the muscle beneath as well as the one that covers it
const patches = meta.patches.map((p) => [p.cell, ...new Set([p.covering, ...p.deep].map((s) => owner.get(s)).filter(Boolean))]).filter((p) => p.length > 1);
const out = {
  joints: meta.joints.map(({ name, parent, position, dof, limits, ease }) => ({
    name, parent, position, dof, limits: Object.fromEntries(Object.entries(limits ?? {}).map(([k, v]) => [k, v.limit])), ...(ease && { ease }),
  })),
  chains: { spine: meta.chains.spine, neck: meta.chains.neck },
  rhythm: meta.drivers.shoulder_rhythm, collar: meta.drivers.follow[0].point, palette: meta.palette,
  layers: meta.layers.map(({ id, defaultColor, cells }) => ({ id, color: defaultColor, cells })),
  muscles: cells, patches, stand: examples.poses.stand.angles,
};
delete out.palette.uv;
fs.writeFileSync(to, JSON.stringify(out)); console.log(to, fs.statSync(to).size);
