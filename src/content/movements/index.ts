// Every movement is a JSON file of its own. The app does not read these files: `src/body3d/tools/bake.mjs` works out the
// poses once and stores them in `src/body3d/poses.*`. Run it after every change here.
import type { Movement } from '../../body3d/movement.ts';
import type { ExerciseId } from '../../contracts/types.ts';

const files = import.meta.glob<Movement>('./*.json', { eager: true, import: 'default' });
const BY_ID = new Map(Object.values(files).map((m) => [m.id, m]));

/** Quiet standing, for when nothing plays. */
export const STAND = BY_ID.get('stand')!;
export const movementOf = (id: ExerciseId): Movement => BY_ID.get(id) ?? STAND;
