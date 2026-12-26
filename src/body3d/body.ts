// The 3D body: its model, its bones, and the places on it that the app can point at.
import { type Bone, type BufferGeometry, type Group, Line3, type Material, MeshLambertMaterial, type SkinnedMesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { MuscleId } from '../contracts/types.ts';
import type { Frame } from './clip.ts';
import { Palette } from './palette.ts';
import { Rig, type RigData, SIDES } from './rig.ts';

/** A point of the skin with what is needed to follow it by hand. */
interface Spot { rest: Vector3; normal: Vector3; joints: number[]; weights: number[] }

let model: Promise<Group> | null = null;
/** One download for all stages of a visit. A failed one can be tried again. */
const load = () => (model ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}body/male.glb`)
  .then((g) => g.scene as Group, (error: unknown) => { model = null; throw error; }));

export class Body {
  readonly object: Group;
  readonly rig: Rig;
  readonly palette: Palette;
  readonly meshes: SkinnedMesh[] = [];
  private readonly bones: Bone[];
  private readonly centre: Vector3;
  private readonly spots = new Map<MuscleId, Spot[]>();

  static async load(data: RigData): Promise<Body> { return new Body(clone(await load()) as Group, data); }

  private constructor(object: Group, data: RigData) {
    this.object = object;
    this.rig = new Rig(data);
    this.palette = new Palette(data);
    this.centre = this.rig.joint('thigh_r').rest.clone().setX(0);
    object.updateMatrixWorld(true);
    object.traverse((o) => {
      const mesh = o as SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.frustumCulled = false; // the bones move it out of its rest bounds
      mesh.material = new MeshLambertMaterial({ map: this.palette.texture });
      this.meshes.push(mesh);
    });
    this.bones = this.rig.joints.map((j) => object.getObjectByName(j.name) as Bone);
    this.findSpots(data);
  }

  show(frame: Frame): void {
    this.bones.forEach((bone, i) => bone.quaternion.fromArray(frame.turns, i * 4));
    const root = this.bones[0]!;
    root.position.copy(this.centre).applyQuaternion(root.quaternion).negate().add(frame.hips);
  }

  /** For each muscle and side the point in the middle of its outer face: from its middle straight away from the bone. */
  private findSpots(data: RigData): void {
    const { cells } = data.palette, n = this.palette.muscles.length;
    type Sum = { at: Vector3; out: Vector3; count: number; best: number; mesh?: SkinnedMesh; vertex: number };
    const sums = Array.from({ length: n * 2 }, (): Sum => ({ at: new Vector3(), out: new Vector3(), count: 0, best: Infinity, vertex: -1 }));
    const p = new Vector3();
    const each = (see: (sum: Sum, mesh: SkinnedMesh, vertex: number) => void) => {
      for (const mesh of this.meshes) {
        const { position, uv } = mesh.geometry.attributes as BufferGeometry['attributes'];
        for (let i = 0; i < position!.count; i++) {
          const own = this.palette.owners[Math.min(cells - 1, Math.floor(uv!.getX(i) * cells))];
          if (!own?.length) continue;
          mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
          if (Math.abs(p.x) > 0.004) see(sums[own[0]! * 2 + (p.x > 0 ? 1 : 0)]!, mesh, i);
        }
      }
    };
    each((s) => { s.at.add(p); s.count++; });
    const line = new Line3(), near = new Vector3(), normal = new Vector3();
    for (const s of sums) {
      s.at.divideScalar(Math.max(1, s.count));
      let least = Infinity;
      for (const joint of this.rig.joints) {
        const parent = this.rig.joints[joint.parent];
        if (!parent || joint.parent === 0 || joint.name.startsWith('thigh')) continue; // no bone runs along these
        line.set(parent.rest, joint.rest).closestPointToPoint(s.at, true, near);
        const d = near.distanceTo(s.at);
        if (d < least) { least = d; s.out.copy(s.at).sub(near).normalize(); }
      }
    }
    each((s, mesh, vertex) => {
      if (normal.fromBufferAttribute(mesh.geometry.attributes['normal']!, vertex).transformDirection(mesh.matrixWorld).dot(s.out) < 0.6) return;
      const along = p.sub(s.at).dot(s.out), d = p.addScaledVector(s.out, -along).length() - along * 0.5;
      if (d < s.best) { s.best = d; s.mesh = mesh; s.vertex = vertex; }
    });
    this.palette.muscles.forEach((id, m) => this.spots.set(id, SIDES.flatMap((_, side): Spot[] => {
      const { mesh, vertex } = sums[m * 2 + side]!;
      if (!mesh) return [];
      const { skinIndex, skinWeight, normal } = mesh.geometry.attributes as BufferGeometry['attributes'];
      const four = [0, 1, 2, 3];
      return [{
        rest: mesh.getVertexPosition(vertex, new Vector3()).applyMatrix4(mesh.matrixWorld),
        normal: new Vector3().fromBufferAttribute(normal!, vertex).transformDirection(mesh.matrixWorld),
        joints: four.map((c) => this.rig.at(mesh.skeleton.bones[skinIndex!.getComponent(vertex, c)]!.name)),
        weights: four.map((c) => skinWeight!.getComponent(vertex, c)),
      }];
    })));
  }

  /** Where the middle of a muscle is now, on both sides, in the scene. */
  spotsOf(id: MuscleId): { point: Vector3; normal: Vector3 }[] {
    const v = new Vector3();
    return (this.spots.get(id) ?? []).map(({ rest, normal, joints, weights }) => {
      const point = new Vector3(), out = new Vector3();
      joints.forEach((j, c) => {
        const w = weights[c]!, bone = this.bones[j]!;
        if (!w) return;
        point.addScaledVector(v.copy(rest).sub(this.rig.joints[j]!.rest).applyMatrix4(bone.matrixWorld), w);
        out.addScaledVector(v.copy(normal).transformDirection(bone.matrixWorld), w);
      });
      return { point, normal: out.normalize() };
    });
  }

  dispose(): void {
    for (const mesh of this.meshes) { (mesh.material as Material).dispose(); mesh.skeleton.dispose(); }
    this.palette.texture.dispose();
    this.palette.ids.dispose();
  }
}
