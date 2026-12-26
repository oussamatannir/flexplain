// Makes public/body/male.glb from the release file of human-muscle-rig: takes out its animations and its one tiny picture,
// which the app does not use, and stores the bone weights in 8 instead of 16 bits. Shape and bones stay as they are.
// Usage: node trim-body.mjs <human-muscle-rig.meshopt.glb> <out.glb>
import fs from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

const [, , from, to] = process.argv, EXT = 'EXT_meshopt_compression';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const file = fs.readFileSync(from), size = file.readUInt32LE(12), gltf = JSON.parse(file.subarray(20, 20 + size).toString('utf8'));
const data = file.subarray(20 + size + 8);

delete gltf.animations; delete gltf.images; delete gltf.textures; delete gltf.samplers;
gltf.materials = gltf.materials.map(({ name, doubleSided }) => ({ name, doubleSided, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } }));

// 1. weights, primitive by primitive
const packed = new Map(); // new bytes per bufferView
const weights = new Set(gltf.meshes.flatMap((m) => m.primitives.map((p) => p.attributes.WEIGHTS_0)));
for (const i of weights) {
  const a = gltf.accessors[i], view = gltf.bufferViews[a.bufferView], e = view.extensions[EXT];
  if (a.componentType !== 5123 || a.byteOffset || e.count !== a.count) throw new Error('weights stored in an unexpected way');
  const raw = new Uint8Array(e.count * e.byteStride);
  MeshoptDecoder.decodeGltfBuffer(raw, e.count, e.byteStride, data.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength), e.mode, e.filter);
  const wide = new Uint16Array(raw.buffer), step = e.byteStride / 2, small = new Uint8Array(e.count * 4);
  for (let v = 0; v < e.count; v++) {
    const four = [0, 1, 2, 3].map((c) => (wide[v * step + c] / 65535) * 255), round = four.map(Math.round);
    round[four.indexOf(Math.max(...four))] += 255 - round.reduce((x, y) => x + y); // still add up to one
    small.set(round, v * 4);
  }
  const bytes = MeshoptEncoder.encodeGltfBuffer(small, e.count, 4, 'ATTRIBUTES');
  packed.set(a.bufferView, bytes);
  Object.assign(a, { componentType: 5121, normalized: true }); delete a.min; delete a.max;
  Object.assign(view, { byteLength: small.length, byteStride: 4 });
  view.extensions[EXT] = { ...e, byteLength: bytes.length, byteStride: 4, mode: 'ATTRIBUTES' }; delete view.extensions[EXT].filter;
}

// 2. keep only what is still pointed at
const accessors = [], views = [], chunks = []; let end = 0, spread = 0;
const viewAt = new Map(), accessorAt = new Map();
const keepView = (i) => {
  if (!viewAt.has(i)) {
    const view = gltf.bufferViews[i], e = view.extensions?.[EXT] ?? view;
    const bytes = packed.get(i) ?? data.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength);
    e.byteOffset = end; chunks.push(bytes, Buffer.alloc(-bytes.length & 3)); end += bytes.length + (-bytes.length & 3);
    if (e !== view) { view.byteOffset = spread; spread += view.byteLength + (-view.byteLength & 3); }
    viewAt.set(i, views.push(view) - 1);
  }
  return viewAt.get(i);
};
const keep = (i) => {
  if (!accessorAt.has(i)) { const a = gltf.accessors[i]; a.bufferView = keepView(a.bufferView); accessorAt.set(i, accessors.push(a) - 1); }
  return accessorAt.get(i);
};
for (const m of gltf.meshes) for (const p of m.primitives) { for (const k in p.attributes) p.attributes[k] = keep(p.attributes[k]); p.indices = keep(p.indices); }
for (const s of gltf.skins) s.inverseBindMatrices = keep(s.inverseBindMatrices);
Object.assign(gltf, { accessors, bufferViews: views });
gltf.buffers[0].byteLength = end; if (gltf.buffers[1]) gltf.buffers[1].byteLength = spread;
gltf.asset.extras.changes = 'Animations and picture removed, bone weights stored in 8 bits.';

let json = Buffer.from(JSON.stringify(gltf)); json = Buffer.concat([json, Buffer.alloc(-json.length & 3, ' ')]);
const head = (length, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(length, 0); b.writeUInt32LE(type, 4); return b; };
const start = Buffer.alloc(12); start.writeUInt32LE(0x46546c67, 0); start.writeUInt32LE(2, 4); start.writeUInt32LE(28 + json.length + end, 8);
fs.writeFileSync(to, Buffer.concat([start, head(json.length, 0x4e4f534a), json, head(end, 0x004e4942), ...chunks]));
console.log(`${file.length} -> ${fs.statSync(to).size} bytes`);
