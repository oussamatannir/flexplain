import type { ExerciseId } from '../../contracts/types.ts';

/** Moves that are offered to users with a 3D demonstration: each passed `src/body3d/tools/check.mjs`, and pictures of it
 *  from the front, the side and between were looked at. */
export const READY: readonly ExerciseId[] = [
  'squat', 'push-up', 'one-arm-row', 'back-squat', 'goblet-squat', 'barbell-bench-press',
  'dumbbell-romanian-deadlift', 'chin-up', 'plank', 'crunch', 'glute-bridge', 'deadlift', 'bent-over-row',
  'overhead-press', 'dumbbell-bench-press', 'dumbbell-shoulder-press', 'lunge', 'hands-raised-push-up',
  'lateral-raise', 'biceps-curl', 'pike-push-up', 'pull-up', 'incline-dumbbell-press', 'lying-leg-raise',
  'russian-twist', 'floor-w-raise',
];
