// Rules shared by weights and bodyweight moves.
import type { Day, ExerciseId } from '../contracts/types.ts';
import { daysBetween } from './days.ts';
import type { Performance } from './log.ts';

/** Where an exercise stands in the plan. */
export interface Context {
  /** Sets the plan asks for this week. */
  sets: number;
  /** Sets it may grow to without making the session too long. */
  most: number;
  /** Easier and harder versions it may be swapped for here. */
  versions: ReadonlySet<ExerciseId>;
  template: number | null;
  /** All sessions of the plan with the same move. They change version together. */
  places: ReadonlySet<number>;
}

const band = (days: number): 0 | 1 | 2 => (days >= 28 ? 2 : days >= 14 ? 1 : 0);
export interface Away { days: number; percent: 10 | 20 }
/** Time away since the exercise was last done. Someone who always comes back after such a gap is not lowered again. */
export function timeAway(log: readonly Performance[], today: Day): Away | null {
  const last = log[log.length - 1];
  if (!last) return null;
  const days = daysBetween(last.session.day, today);
  const now = band(days);
  const before = log.length > 1 ? band(daysBetween(log[log.length - 2]!.session.day, last.session.day)) : 0;
  return now === 0 || before >= now ? null : { days, percent: now === 2 ? 20 : 10 };
}
