// Every kind of exercise owns one painted court line. The colours come from the contract, so the 3D floor uses the same ones.
import { exercise } from '../content/exercises.ts';
import { LINE_COLOURS } from '../contracts/body3d.ts';
import type { ExerciseId, Slot } from '../contracts/types.ts';

export const SLOT_NAMES: Record<Slot, string> = {
  squat: 'Squat', hinge: 'Hinge', push: 'Push', pull: 'Pull', 'single-leg': 'Single leg', core: 'Core', small: 'Small moves',
};
export const SLOTS = Object.keys(SLOT_NAMES) as Slot[];
export const lineOf = (id: ExerciseId) => LINE_COLOURS[exercise(id).slot];
