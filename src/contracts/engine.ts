// What `src/engine/index.ts` exports. All pure: no clock, storage, randomness or screen inside.
import type {
  Change, Day, Equipment, ExerciseId, FinishSummary, Instant, MuscleId, MuscleLoad, NextSet, Plan, Prescription,
  Profile, Rebuilt, Session, SessionItem, SetResult, Snapshot, WeekWork, Weight,
} from './types.ts';

export interface Engine {
  makePlan(profile: Profile, equipment: Equipment, now: Instant): Plan;
  newSnapshot(profile: Profile, equipment: Equipment, now: Instant): Snapshot;
  /** The next `count` sessions, first one first. Never earlier than today. An active session is not included. */
  upcoming(s: Snapshot, now: Instant, count: number): Session[]; // a stored planned session of today replaces the first
  /** Today's session if one is due today, else null. */
  dueToday(s: Snapshot, now: Instant): Session | null;
  /** Called on opening the app: drops a changed session whose day has passed and puts `carryBefore` back. */
  tidy(s: Snapshot, now: Instant): Snapshot;
  /** Ends the active session: status 'done', `moved` shifted down by one, `carry` used up by this session removed. */
  finish(s: Snapshot, sessionId: string, now: Instant): Snapshot;
  prescribe(s: Snapshot, id: ExerciseId, now: Instant): Prescription;
  /** Weights the user can make for this exercise, lightest first. Empty for bodyweight moves. */
  weightsFor(id: ExerciseId, equipment: Equipment): Weight[];
  /** Plates for one side of the bar, heaviest first; null if it cannot be made. */
  platesFor(weight: Weight, equipment: Equipment): Weight[] | null;
  /** What comes next inside an exercise, given what has been done so far. */
  nextSet(item: SessionItem, equipment: Equipment): NextSet;
  /** Expected length in minutes. */
  minutesOf(items: SessionItem[]): number;
  rebuild(s: Snapshot, session: Session, change: Change, now: Instant): Rebuilt;
  summary(s: Snapshot, session: Session, now: Instant): FinishSummary;
  /** Snapshot after moving the n-th upcoming session (0 = next) to a day, plus a warning to show or null. */
  moveSession(s: Snapshot, index: number, day: Day, now: Instant): { snapshot: Snapshot; warning: string | null };
  /** Past weeks, this week and the next three. */
  weeks(s: Snapshot, now: Instant, past: number): WeekWork[];
  muscles(s: Snapshot, at: Instant): Record<MuscleId, MuscleLoad>;
  /** A fictional person with eight weeks of training, built by running the engine itself. */
  example(now: Instant): Snapshot;
  dayOf(now: Instant): Day;
  /** Longest finished stretch for a chart: best working weight or reps per day for one exercise. */
  history(s: Snapshot, id: ExerciseId): { day: Day; weight: Weight | null; results: SetResult[] }[];
}
