// Works out all poses of a movement from its few written keys. Only the tools do this, never the app: it takes up to two
// seconds for one movement.
import { Vector3 } from 'three';
import { Clip, Frame } from './clip.ts';
import { type Movement, plan, poseAt } from './movement.ts';
import { PAD } from './props.ts';
import type { Rig } from './rig.ts';

const RATE = 30;
const cm = (v: Vector3) => v.toArray().map((n) => Math.round(n * 100) / 100) as [number, number, number];

export function bake(rig: Rig, movement: Movement): Clip {
  const { duration, still, turn, props = [], keys } = movement, p = plan(rig, movement), n = Math.round(duration * RATE);
  const low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate();
  const reachOf = (p: Vector3, x: number, y: number, z: number) => {
    low.min(new Vector3(p.x - x, p.y - y, p.z - z)); high.max(new Vector3(p.x + x, p.y + y, p.z + z));
  };
  const frames = Array.from({ length: n }, (_, i) => {
    const pose = poseAt(rig, p, (i / n) * duration + keys[0]!.time), frame = new Frame(rig.joints.length, props.length);
    pose.q.forEach((q, j) => q.toArray(frame.turns, j * 4));
    frame.hips.copy(pose.hips);
    for (const at of pose.world.position.slice(1)) reachOf(at, 0.06, 0.06, 0.06);
    reachOf(pose.world.position[rig.at('head')]!, 0.1, 0.17, 0.1);
    props.forEach((prop, k) => {
      const { position, rotation } = pose.props[k]!, own = frame.props[k]!;
      own.position.copy(position); own.rotation.copy(rotation);
      if (prop.kind === 'barbell') reachOf(position, 0.6, 0.2, 0.2);
      else if (prop.kind === 'pull-up-bar') reachOf(position, 0.5, 0.04, 0.1);
      else if (prop.kind === 'dumbbell') reachOf(position, 0.1, 0.1, 0.1);
      else for (const z of [-PAD.seat, PAD.back]) reachOf(new Vector3(0, prop.seat, z).applyQuaternion(rotation).add(position), 0.06, 0, 0.06);
    });
    return frame;
  });
  low.y = 0;
  return new Clip({ duration, still, turn, props, frames: n, low: cm(low), high: cm(high) }, frames);
}
