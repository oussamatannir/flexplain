// The stored movements: `poses.json` says what there is, `poses.bin` holds the poses, packed like the model itself.
// Both are written by `tools/bake.mjs`.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ExerciseId } from '../contracts/types.ts';
import { Clip, type ClipInfo, Frame } from './clip.ts';
import list from './poses.json';
import address from './poses.bin?url';

/** Where a movement's turns and places start in the file, and how many bytes they take. */
interface Stored extends ClipInfo { turns: number[]; places: number[] }
const STORED = list as unknown as { joints: number; moves: Partial<Record<ExerciseId | 'stand', Stored>> };
/** Places are stored in steps of a tenth of a millimetre, see `tools/bake.mjs`. */
const STEP = 1e-4;

let file: Promise<Uint8Array> | null = null;
const load = () => (file ??= Promise.all([
  fetch(address).then(async (r) => { if (!r.ok) throw new Error(`poses: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }),
  MeshoptDecoder.ready,
]).then(([bytes]) => bytes, (error: unknown) => { file = null; throw error; }));

export class Poses {
  private readonly bytes: Uint8Array;
  private readonly clips = new Map<Stored, Clip>();
  private constructor(bytes: Uint8Array) { this.bytes = bytes; }
  static async load(): Promise<Poses> { return new Poses(await load()); }

  /** A movement that is not stored is shown as quiet standing. */
  clip(id: ExerciseId | 'stand'): Clip {
    const stored = STORED.moves[id] ?? STORED.moves.stand!;
    let clip = this.clips.get(stored);
    if (!clip) this.clips.set(stored, (clip = this.unpack(stored)));
    return clip;
  }

  private unpack(stored: Stored): Clip {
    const { joints } = STORED, { frames: n, props } = stored;
    const read = ([from, length]: number[], tracks: number, filter?: string) => {
      const out = new Int16Array(tracks * n * 4);
      MeshoptDecoder.decodeGltfBuffer(new Uint8Array(out.buffer), tracks * n, 8, this.bytes.subarray(from, from! + length!), 'ATTRIBUTES', filter);
      return out;
    };
    // one track after the other: all poses of the first joint, all of the second, ...; equipment comes after the joints
    const turns = read(stored.turns, joints + props.length, 'QUATERNION'), places = read(stored.places, 1 + props.length);
    return new Clip(stored, Array.from({ length: n }, (_, i) => {
      const frame = new Frame(joints, props.length);
      for (let j = 0; j < joints; j++) for (let c = 0; c < 4; c++) frame.turns[j * 4 + c] = turns[(j * n + i) * 4 + c]! / 32767;
      frame.hips.fromArray(places, i * 4).multiplyScalar(STEP);
      frame.props.forEach((p, k) => {
        p.position.fromArray(places, ((k + 1) * n + i) * 4).multiplyScalar(STEP);
        p.rotation.fromArray(turns, ((joints + k) * n + i) * 4).normalize();
      });
      return frame;
    }));
  }
}
