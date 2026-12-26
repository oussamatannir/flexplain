// Writes poses.json and poses.bin from the movement files: node bake.mjs. Takes about half a minute.
import fs from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { Quaternion } from 'three';
import { READY } from '../../content/movements/ready.ts';
import { bake } from '../bake.ts';
import { Rig } from '../rig.ts';
import { sourceOf } from './source.ts';

const STEP = 1e-4, BITS = 13, here = (p) => new URL(p, import.meta.url), read = (p) => JSON.parse(fs.readFileSync(here(p)));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const rig = new Rig(read('../male.json')), joints = rig.joints.length, chunks = [], moves = {};
let end = 0, worst = 0;
const store = (bytes) => { chunks.push(bytes); const at = [end, bytes.length]; end += bytes.length; return at; };

for (const id of ['stand', ...READY]) {
  const { info, frames } = bake(rig, read(`../../content/movements/${id}.json`)), n = frames.length, props = info.props.length;
  const turns = new Float32Array((joints + props) * n * 4), places = new Int16Array((1 + props) * n * 4);
  frames.forEach((f, i) => {
    for (let j = 0; j < joints; j++) for (let c = 0; c < 4; c++) turns[(j * n + i) * 4 + c] = f.turns[j * 4 + c];
    places.set(f.hips.toArray().map((v) => Math.round(v / STEP)), i * 4);
    f.props.forEach((p, k) => {
      p.rotation.toArray(turns, ((joints + k) * n + i) * 4);
      places.set(p.position.toArray().map((v) => Math.round(v / STEP)), ((k + 1) * n + i) * 4);
    });
  });
  const filtered = MeshoptEncoder.encodeFilterQuat(turns, (joints + props) * n, 8, BITS), packed = MeshoptEncoder.encodeGltfBuffer(filtered, (joints + props) * n, 8, 'ATTRIBUTES');
  const back = new Int16Array((joints + props) * n * 4);
  MeshoptDecoder.decodeGltfBuffer(new Uint8Array(back.buffer), (joints + props) * n, 8, packed, 'ATTRIBUTES', 'QUATERNION');
  for (let q = 0; q < back.length; q += 4) worst = Math.max(worst, new Quaternion().fromArray(back, q).normalize().angleTo(new Quaternion().fromArray(turns, q)));
  moves[id] = { ...info, turns: store(packed), places: store(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(places.buffer), (1 + props) * n, 8, 'ATTRIBUTES')) };
}
fs.writeFileSync(here('../poses.json'), `{"source":"${sourceOf()}","joints":${joints},"moves":{\n${Object.entries(moves).map(([id, m]) => `"${id}":${JSON.stringify(m)}`).join(',\n')}\n}}\n`);
fs.writeFileSync(here('../poses.bin'), Buffer.concat(chunks));
console.log(`${Object.keys(moves).length} movements, ${end} bytes, largest rounding ${((worst * 180) / Math.PI).toFixed(3)} degrees`);
