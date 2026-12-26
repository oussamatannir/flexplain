import type { Body3d } from '../contracts/body3d.ts';
import { READY } from '../content/movements/ready.ts';
import { Body } from './body.ts';
import male from './male.json';
import { Poses } from './poses.ts';
import type { RigData } from './rig.ts';
import { stageOf } from './stage.ts';

let known: boolean | null = null;
/** Drawing without a graphics chip would be far too slow, so that counts as no support. */
export const supported: Body3d['supported'] = () => {
  if (known !== null) return known;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    known = gl !== null;
  } catch { known = false; }
  return known;
};
export const createStage: Body3d['createStage'] = async (canvas, options) => {
  const [body, poses] = await Promise.all([Body.load(male as unknown as RigData), Poses.load()]);
  return stageOf(canvas, options, body, poses);
};
export const readyMoves: Body3d['readyMoves'] = READY;
