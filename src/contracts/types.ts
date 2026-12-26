// Shared data types. Every part of the app talks in these. Changing them needs the lead.

export type Unit = 'kg' | 'lb';
/** Kept exactly as the user entered it, so 45 lb never becomes 44.9. */
export interface Weight { value: number; unit: Unit }

export type MuscleId =
  | 'chest' | 'shoulders' | 'triceps' | 'biceps' | 'forearms' | 'traps' | 'lats' | 'upper_back' | 'lower_back'
  | 'abs' | 'obliques' | 'glutes' | 'quads' | 'hamstrings' | 'adductors' | 'hip_abductors' | 'calves';
/** Muscles that carry a weekly target. `back` is lats and upper back together. */
export type TargetId = 'chest' | 'back' | 'shoulders' | 'quads' | 'hamstrings' | 'glutes' | 'abs';
/** Places a user can mark as sore. */
export type BodyArea = 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'lower_back' | 'hip' | 'knee' | 'ankle';

export type ExerciseId =
  | 'squat' | 'hands-raised-push-up' | 'push-up' | 'pike-push-up' | 'floor-w-raise' | 'glute-bridge' | 'lunge'
  | 'plank' | 'lying-leg-raise' | 'crunch' | 'russian-twist'
  | 'slow-lowering-chin-up' | 'chin-up' | 'pull-up'
  | 'goblet-squat' | 'dumbbell-romanian-deadlift' | 'one-arm-row' | 'dumbbell-bench-press' | 'incline-dumbbell-press'
  | 'dumbbell-shoulder-press' | 'lateral-raise' | 'biceps-curl'
  | 'back-squat' | 'barbell-bench-press' | 'bent-over-row' | 'overhead-press' | 'deadlift';

export type Slot = 'squat' | 'hinge' | 'push' | 'pull' | 'single-leg' | 'core' | 'small';
/** `dumbbell` = one dumbbell, `dumbbells` = a matching pair; the weight shown is always one dumbbell. */
export type Load = 'none' | 'bar' | 'dumbbell' | 'dumbbells' | 'barbell';

export interface Exercise {
  id: ExerciseId;
  name: string;
  slot: Slot;
  /** Which half of the body, for 4-day plans. */
  half: 'upper' | 'lower' | 'core';
  load: Load;
  bench: 'none' | 'flat' | 'incline';
  measure: 'reps' | 'seconds';
  perSide: boolean;
  /** Decides rest and the size of a first-weight step. */
  size: 'big-barbell' | 'big' | 'small';
  main: MuscleId[];
  help: MuscleId[];
  /** Areas this move loads; it is taken out when one of them is sore. */
  loads: BodyArea[];
  easier?: ExerciseId;
  harder?: ExerciseId;
}

export type Goal = 'strength' | 'muscle' | 'fitness';
export type Experience = 'new' | 'some' | 'regular';
export type SessionMinutes = 20 | 30 | 45 | 60;
export interface Profile {
  goal: Goal;
  daysPerWeek: 2 | 3 | 4;
  minutes: SessionMinutes;
  experience: Experience;
  unit: Unit;
  body: 'male' | 'female';
  /** Weights the user already knows, from setup. */
  known: Partial<Record<ExerciseId, Weight>>;
}
export interface Equipment {
  /** One entry per weight owned. `count` 1 means it cannot be used for two-dumbbell moves. */
  dumbbells: { weight: Weight; count: 1 | 2 }[];
  barbell: null | { bar: Weight; plates: { weight: Weight; pairs: number }[] };
  bench: 'none' | 'flat' | 'adjustable';
  pullUpBar: boolean;
}

/** Local calendar day, `YYYY-MM-DD`. */
export type Day = string;
/** Milliseconds since 1970. */
export type Instant = number;

export type ReasonCode =
  | 'ready' | 'easy' | 'not-yet' | 'too-heavy' | 'time-away' | 'your-change' | 'fits-equipment' | 'big-jump'
  | 'first-find' | 'known' | 'harder-version' | 'easier-version' | 'more-reps' | 'more-sets' | 'longer-hold';
export interface Reason {
  code: ReasonCode;
  /** Short, plain fact: "You did 12, 12 and 12 reps". */
  title: string;
  /** One sentence saying what follows from it. */
  detail: string;
  /** Change it causes, in the unit of the prescription's `amount`. 0 when it changes nothing. */
  delta: number;
}

/** What to do for one exercise, with reasons that add up: `from` + sum of deltas = `amount`. */
export interface Prescription {
  exerciseId: ExerciseId;
  sets: number;
  /** Reps, or seconds for holds. */
  target: { low: number; high: number };
  /** Reps asked for on every set before the weight rises; at least `target.high`. */
  required: number;
  restSeconds: number;
  /** null for bodyweight moves, and while a first weight still has to be found. */
  weight: Weight | null;
  /** True when the first session has to find the weight. `weight` is then the starting try. */
  finding: boolean;
  /** What the reasons add up to: the weight, or the seconds or reps for bodyweight moves. */
  amount: { from: number | null; to: number | null; unit: Unit | 's' | 'reps' };
  /** Day this exercise was last done. */
  last: Day | null;
  /** One line that sums it up: "You earned the extra weight." */
  headline: string;
  reasons: Reason[];
}

export interface SetResult {
  weight: Weight | null;
  /** Reps, or seconds for holds. */
  done: number;
  /** How many more were possible; 4 means "4 or more". null for holds. */
  left: 0 | 1 | 2 | 3 | 4 | null;
  /** A try while finding the first weight; it never counts as a working set. */
  finding?: boolean;
  at: Instant;
}
export interface SessionItem {
  prescription: Prescription;
  /** Set when the user typed another weight; wins over the prescription and becomes the next start. */
  override?: Weight;
  results: SetResult[];
  skipped?: boolean;
}
export type SessionStatus = 'planned' | 'active' | 'done';
export interface Session {
  id: string;
  /** Which template of the week it comes from: 0, 1, 2, 3. */
  template: number;
  name: string;
  status: SessionStatus;
  day: Day;
  startedAt: Instant | null;
  finishedAt: Instant | null;
  items: SessionItem[];
  /** The version before "What changed today?", so it can be undone. */
  before?: SessionItem[];
  /** `Snapshot.carry` as it was before that change, for undo and for a changed session that is never started. */
  carryBefore?: { id: ExerciseId; sets: number }[];
  /** Work taken out of an earlier session and added here. */
  carried?: ExerciseId[];
}

export interface PlanTemplate { name: string; exercises: { id: ExerciseId; sets: number }[] }
export interface Plan {
  createdAt: Instant;
  templates: PlanTemplate[];
  /** Weekly sets aimed for and reached by the templates once a beginner has built up. */
  targets: Record<TargetId, { wanted: number; planned: number }>;
  /** Plain sentences, such as "45 minutes is not enough for 10 sets of back work. A fourth day would fix it." */
  notes: string[];
}

export interface Settings {
  motion: 'system' | 'reduced';
  sound: boolean;
  lastBackupAt: Instant | null;
}

/** Everything known about one person. The engine reads this and nothing else. */
export interface Snapshot {
  profile: Profile;
  equipment: Equipment;
  plan: Plan;
  /** Finished and active sessions, oldest first. A planned one is stored only when the user changed it before starting:
   *  status 'planned', today's day. It stands in for the first upcoming session until its day has passed. */
  sessions: Session[];
  /** Days the user picked by dragging: n-th session still to do -> day. Cleared when that session is done. */
  moved: Record<number, Day>;
  /** Work waiting for the next session after a shortened one. */
  carry: { id: ExerciseId; sets: number }[];
  settings: Settings;
}

export type Change =
  | { kind: 'time'; minutes: 10 | 20 | 30 | 45 }
  | { kind: 'equipment'; equipment: Equipment }
  | { kind: 'sore'; areas: BodyArea[] };
export interface Rebuilt {
  items: SessionItem[];
  minutes: number;
  /** What was given up or swapped, in plain words, one per line of the comparison. */
  changes: { exerciseId: ExerciseId; what: 'dropped' | 'moved' | 'fewer-sets' | 'swapped'; to?: ExerciseId; text: string }[];
  /** Work to put in `Snapshot.carry` once accepted. */
  carry: { id: ExerciseId; sets: number }[];
  /** General advice, for example about pain. */
  advice: string | null;
}

export type NextSet =
  | { kind: 'find'; weight: Weight; tryNumber: number; text: string }
  | { kind: 'found'; weight: Weight; text: string }
  | { kind: 'work'; weight: Weight | null; setNumber: number; text: string | null }
  | { kind: 'finished' };

export interface FinishSummary {
  minutes: number;
  sets: number;
  /** Total moved, in the profile's unit; bodyweight moves are left out. */
  lifted: number;
  /** What the next session of each exercise will ask for, as it would be prescribed today. */
  next: { exerciseId: ExerciseId; prescription: Prescription }[];
}

export type LoadWord = 'trained hard' | 'trained lightly' | 'rested';
export interface MuscleLoad { value: number; word: LoadWord; lastSets: { exerciseId: ExerciseId; day: Day; sets: number }[] }

export interface WeekWork {
  start: Day;
  /** Working sets done, or planned for weeks ahead. */
  sets: number;
  kind: 'past' | 'current' | 'ahead';
  band: { low: number; high: number };
}
