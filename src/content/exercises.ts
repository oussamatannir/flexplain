import type { Exercise, ExerciseId, MuscleId, TargetId } from '../contracts/types.ts';

type Row = [id: ExerciseId, name: string, slot: Exercise['slot'], half: Exercise['half'], load: Exercise['load'], size: Exercise['size'],
  main: MuscleId[], help: MuscleId[], loads: Exercise['loads'], more?: Partial<Exercise>];

const ROWS: Row[] = [
  // no equipment
  ['squat', 'Squat', 'squat', 'lower', 'none', 'big', ['quads', 'glutes'], ['adductors', 'hamstrings'], ['knee', 'hip', 'ankle'], { harder: 'lunge' }],
  ['hands-raised-push-up', 'Hands-raised push-up', 'push', 'upper', 'none', 'big', ['chest'], ['triceps', 'shoulders'], ['shoulder', 'elbow', 'wrist'], { harder: 'push-up' }],
  ['push-up', 'Push-up', 'push', 'upper', 'none', 'big', ['chest'], ['triceps', 'shoulders', 'abs'], ['shoulder', 'elbow', 'wrist'], { easier: 'hands-raised-push-up', harder: 'pike-push-up' }],
  ['pike-push-up', 'Pike push-up', 'push', 'upper', 'none', 'big', ['shoulders'], ['triceps', 'chest'], ['shoulder', 'elbow', 'wrist', 'neck'], { easier: 'push-up' }],
  ['floor-w-raise', 'Floor W-raise', 'pull', 'upper', 'none', 'small', ['upper_back'], ['shoulders', 'traps'], ['shoulder', 'neck', 'lower_back']],
  ['glute-bridge', 'Glute bridge', 'hinge', 'lower', 'none', 'big', ['glutes'], ['hamstrings'], ['hip', 'lower_back']],
  ['lunge', 'Lunge', 'single-leg', 'lower', 'none', 'big', ['quads', 'glutes'], ['hamstrings', 'adductors'], ['knee', 'hip', 'ankle'], { perSide: true, easier: 'squat' }],
  ['plank', 'Plank', 'core', 'core', 'none', 'small', ['abs'], ['obliques', 'shoulders'], ['shoulder', 'elbow', 'lower_back'], { measure: 'seconds' }],
  ['lying-leg-raise', 'Lying leg raise', 'core', 'core', 'none', 'small', ['abs'], ['obliques'], ['hip', 'lower_back'], { easier: 'crunch' }],
  ['crunch', 'Crunch', 'core', 'core', 'none', 'small', ['abs'], ['obliques'], ['neck', 'lower_back'], { harder: 'lying-leg-raise' }],
  ['russian-twist', 'Russian twist', 'core', 'core', 'none', 'small', ['obliques'], ['abs'], ['lower_back', 'hip']],
  // pull-up bar
  ['slow-lowering-chin-up', 'Slow lowering chin-up', 'pull', 'upper', 'bar', 'big', ['lats'], ['biceps', 'upper_back', 'forearms'], ['shoulder', 'elbow'], { harder: 'chin-up' }],
  ['chin-up', 'Chin-up', 'pull', 'upper', 'bar', 'big', ['lats', 'biceps'], ['upper_back', 'forearms'], ['shoulder', 'elbow'], { easier: 'slow-lowering-chin-up', harder: 'pull-up' }],
  ['pull-up', 'Pull-up', 'pull', 'upper', 'bar', 'big', ['lats'], ['upper_back', 'biceps', 'forearms'], ['shoulder', 'elbow'], { easier: 'chin-up' }],
  // dumbbells
  ['goblet-squat', 'Goblet squat', 'squat', 'lower', 'dumbbell', 'big', ['quads', 'glutes'], ['adductors', 'hamstrings', 'forearms'], ['knee', 'hip', 'ankle', 'wrist']],
  ['dumbbell-romanian-deadlift', 'Romanian deadlift', 'hinge', 'lower', 'dumbbells', 'big', ['hamstrings', 'glutes'], ['lower_back', 'forearms'], ['lower_back', 'hip']],
  ['one-arm-row', 'One-arm row', 'pull', 'upper', 'dumbbell', 'big', ['lats', 'upper_back'], ['biceps', 'forearms'], ['shoulder', 'elbow', 'lower_back'], { perSide: true, bench: 'incline' }],
  ['dumbbell-bench-press', 'Dumbbell bench press', 'push', 'upper', 'dumbbells', 'big', ['chest'], ['triceps', 'shoulders'], ['shoulder', 'elbow', 'wrist'], { bench: 'flat' }],
  ['incline-dumbbell-press', 'Incline dumbbell press', 'push', 'upper', 'dumbbells', 'big', ['chest', 'shoulders'], ['triceps'], ['shoulder', 'elbow', 'wrist'], { bench: 'incline' }],
  ['dumbbell-shoulder-press', 'Dumbbell shoulder press', 'push', 'upper', 'dumbbells', 'big', ['shoulders'], ['triceps', 'traps'], ['shoulder', 'elbow', 'wrist', 'neck']],
  ['lateral-raise', 'Lateral raise', 'small', 'upper', 'dumbbells', 'small', ['shoulders'], ['traps'], ['shoulder', 'neck']],
  ['biceps-curl', 'Biceps curl', 'small', 'upper', 'dumbbells', 'small', ['biceps'], ['forearms'], ['elbow', 'wrist']],
  // barbell
  ['back-squat', 'Back squat', 'squat', 'lower', 'barbell', 'big-barbell', ['quads', 'glutes'], ['adductors', 'hamstrings', 'lower_back'], ['knee', 'hip', 'ankle', 'lower_back', 'shoulder']],
  ['barbell-bench-press', 'Barbell bench press', 'push', 'upper', 'barbell', 'big-barbell', ['chest'], ['triceps', 'shoulders'], ['shoulder', 'elbow', 'wrist'], { bench: 'flat' }],
  ['bent-over-row', 'Bent-over row', 'pull', 'upper', 'barbell', 'big-barbell', ['lats', 'upper_back'], ['biceps', 'lower_back', 'forearms'], ['lower_back', 'elbow', 'shoulder']],
  ['overhead-press', 'Overhead press', 'push', 'upper', 'barbell', 'big-barbell', ['shoulders'], ['triceps', 'traps'], ['shoulder', 'elbow', 'wrist', 'neck', 'lower_back']],
  ['deadlift', 'Deadlift', 'hinge', 'lower', 'barbell', 'big-barbell', ['glutes', 'hamstrings'], ['lower_back', 'quads', 'traps', 'forearms'], ['lower_back', 'hip', 'knee']],
];

export const EXERCISES: readonly Exercise[] = ROWS.map(([id, name, slot, half, load, size, main, help, loads, more]) =>
  ({ id, name, slot, half, load, size, main, help, loads, bench: 'none', measure: 'reps', perSide: false, ...more }));
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));
export const exercise = (id: ExerciseId): Exercise => BY_ID.get(id)!;

export const MUSCLE_NAMES: Record<MuscleId, string> = {
  chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', biceps: 'Biceps', forearms: 'Forearms', traps: 'Traps', lats: 'Lats',
  upper_back: 'Upper back', lower_back: 'Lower back', abs: 'Abs', obliques: 'Side abs', glutes: 'Glutes', quads: 'Front thighs',
  hamstrings: 'Back thighs', adductors: 'Inner thighs', hip_abductors: 'Outer hips', calves: 'Calves',
};
export const TARGET_MUSCLES: Record<TargetId, { name: string; muscles: MuscleId[] }> = {
  chest: { name: 'Chest', muscles: ['chest'] }, back: { name: 'Back', muscles: ['lats', 'upper_back'] },
  shoulders: { name: 'Shoulders', muscles: ['shoulders'] }, quads: { name: 'Front thighs', muscles: ['quads'] },
  hamstrings: { name: 'Back thighs', muscles: ['hamstrings'] }, glutes: { name: 'Glutes', muscles: ['glutes'] },
  abs: { name: 'Abs', muscles: ['abs'] },
};
