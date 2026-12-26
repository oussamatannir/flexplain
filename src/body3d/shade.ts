// The shadow on the floor comes from simple shapes along the limbs, not from the many triangles of the body.
import { CapsuleGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, type Object3D, Quaternion, Vector3 } from 'three';

/** From joint, to joint, thickness, and how much further it goes past the second one. */
const PARTS: [string, string, number, number][] = [
  ['pelvis', 'spine_03', 0.12, 0], ['spine_03', 'neck_01', 0.13, 0], ['neck_02', 'head', 0.09, 0.09], ['clavicle_r', 'clavicle_l', 0.1, 0],
  ...['_r', '_l'].flatMap((s): [string, string, number, number][] => [
    ['upper_arm' + s, 'forearm' + s, 0.048, 0], ['forearm' + s, 'hand' + s, 0.036, 0], ['hand' + s, 'middle_03' + s, 0.034, 0.03],
    ['spine_05', 'upper_arm' + s, 0.07, 0], ['pelvis', 'thigh' + s, 0.1, 0], ['thigh' + s, 'shin' + s, 0.075, 0],
    ['shin' + s, 'foot' + s, 0.05, 0], ['foot' + s, 'toes' + s, 0.036, 0.05],
  ]),
];

export class Shade {
  readonly mesh = new InstancedMesh(new CapsuleGeometry(1, 0.001, 4, 10), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }), PARTS.length);
  private readonly ends: [Object3D, Object3D][];

  constructor(body: Object3D) {
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.ends = PARTS.map(([a, b]) => [body.getObjectByName(a)!, body.getObjectByName(b)!]);
  }
  /** Call after the bones have their place in the scene. */
  follow(): void {
    const a = new Vector3(), b = new Vector3(), up = new Vector3(0, 1, 0), turn = new Quaternion(), size = new Vector3(), m = new Matrix4();
    this.ends.forEach(([from, to], i) => {
      const [, , thick, past] = PARTS[i]!;
      a.setFromMatrixPosition(from.matrixWorld);
      b.setFromMatrixPosition(to.matrixWorld).sub(a);
      const length = b.length() || 1e-3;
      b.divideScalar(length);
      turn.setFromUnitVectors(up, b);
      size.set(thick, (length + past) / 2 + thick * 0.6, thick);
      this.mesh.setMatrixAt(i, m.compose(a.addScaledVector(b, (length + past) / 2), turn, size));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as MeshBasicMaterial).dispose(); this.mesh.dispose(); }
}
