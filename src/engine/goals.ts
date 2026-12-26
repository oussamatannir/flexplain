// The tables of the training goals, and how long things take.
import type { Exercise, Goal, Prescription, SessionItem, TargetId } from '../contracts/types.ts';
import { exercise, TARGET_MUSCLES } from '../content/exercises.ts';

export const HOLD = { low: 20, high: 45, step: 5 };
export const MOST_SETS = 4;
export const FEWEST_SETS = 2;
/** Bodyweight moves without a harder version keep adding reps up to here. */
export const MOST_REPS = 20;
export const TARGETS = Object.keys(TARGET_MUSCLES) as TargetId[];
export const WEEKLY_SETS: Record<Goal, number> = { strength: 6, muscle: 10, fitness: 6 };
const REST: Record<Goal, Record<Exercise['size'], number>> = {
  strength: { 'big-barbell': 180, big: 120, small: 60 },
  muscle: { 'big-barbell': 150, big: 90, small: 60 },
  fitness: { 'big-barbell': 120, big: 75, small: 45 },
};
export const restFor = (e: Exercise, goal: Goal): number => REST[goal][e.size];
export const rangeFor = (e: Exercise, goal: Goal): { low: number; high: number } =>
  e.measure === 'seconds' ? { low: HOLD.low, high: HOLD.high }
    : goal !== 'strength' ? { low: 8, high: 12 }
      : e.load === 'barbell' ? { low: 4, high: 6 } : { low: 6, high: 8 };

/** What one set of a move counts towards each weekly target: 1 as a main muscle, 0.5 as a helper. */
export const counts = (e: Exercise, target: TargetId): number => {
  const { muscles } = TARGET_MUSCLES[target];
  return muscles.some((m) => e.main.includes(m)) ? 1 : muscles.some((m) => e.help.includes(m)) ? 0.5 : 0;
};
export const mainTargets = (e: Exercise): TargetId[] => TARGETS.filter((t) => counts(e, t) === 1);
export const sameWork = (a: Exercise, b: Exercise): boolean => mainTargets(a).some((t) => mainTargets(b).includes(t));

const SECONDS_PER_REP = 3;
export const SETUP = 60;
/** Two light tries of about a minute each, while a first weight is being found. */
const FINDING = 120;
export const secondsPerSet = (e: Exercise, amount: number, rest: number): number =>
  (e.measure === 'seconds' ? amount : amount * SECONDS_PER_REP) * (e.perSide ? 2 : 1) + rest;
export const middle = (range: { low: number; high: number }): number => Math.ceil((range.low + range.high) / 2);
export const secondsFor = (e: Exercise, sets: number, amount: number, rest: number): number => sets * secondsPerSet(e, amount, rest) + SETUP;

export const secondsOf = (p: Prescription): number => {
  const e = exercise(p.exerciseId);
  const amount = p.amount.unit === 'reps' || p.amount.unit === 's' ? p.amount.to ?? middle(p.target) : middle(p.target);
  return secondsFor(e, p.sets, amount, p.restSeconds) + (p.finding ? FINDING : 0);
};
export const secondsOfItems = (items: readonly SessionItem[]): number =>
  items.reduce((sum, it) => sum + (it.skipped ? 0 : secondsOf(it.prescription)), 0);
export const minutesOf = (items: SessionItem[]): number => Math.ceil(secondsOfItems(items) / 60);
