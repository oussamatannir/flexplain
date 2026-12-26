import type { ExerciseId } from '../contracts/types.ts';

export interface HowTo {
  /** What to do, in order. */
  steps: string[];
  /** Common mistakes, each with what to do instead. */
  mistakes: string[];
  /** Where the work should be felt. */
  feel: string;
}

export const HOWTO: Record<ExerciseId, HowTo> = {
  squat: {
    steps: ['Stand with your feet about shoulder width apart, toes turned out a little.', 'Sit down between your hips, with your knees following your toes.', 'Go as low as you can while your heels stay on the floor.', 'Push the floor away and stand up tall.'],
    mistakes: ['Heels lift: go less deep, or raise your heels on a thin book.', 'Knees fall inward: push them out over your toes.'],
    feel: 'Front of the thighs and glutes.',
  },
  'hands-raised-push-up': {
    steps: ['Put your hands on a bench or a sturdy table, a little wider than your shoulders.', 'Walk your feet back until your body is one straight line.', 'Lower your chest to the edge.', 'Push back up without letting your hips drop.'],
    mistakes: ['Hips sag: squeeze your glutes and stomach before each rep.', 'Too hard or too easy: a higher surface makes it lighter, a lower one makes it heavier.'],
    feel: 'Chest, with help from the back of the arms.',
  },
  'push-up': {
    steps: ['Put your hands on the floor, a little wider than your shoulders.', 'Make one straight line from head to heels.', 'Lower your chest until it is just above the floor, elbows pointing back at an angle.', 'Push up until your arms are straight.'],
    mistakes: ['Elbows point straight out to the sides: bring them closer to your body.', 'Only the head goes down: lead with your chest.'],
    feel: 'Chest, with help from the shoulders and the back of the arms.',
  },
  'pike-push-up': {
    steps: ['Start as for a push-up, then walk your feet in and lift your hips high.', 'Look back toward your feet.', 'Bend your arms and lower your head to a spot just in front of your hands.', 'Push back up to the high hip position.'],
    mistakes: ['It turns into a normal push-up: keep your hips high the whole time.', 'Head lands between the hands: aim in front of them.'],
    feel: 'Shoulders and the back of the arms.',
  },
  'floor-w-raise': {
    steps: ['Lie on your front with your forehead just above the floor.', 'Bend your arms so that your arms and body make a W.', 'Squeeze your shoulder blades together and lift your arms.', 'Hold for a second, then lower slowly.'],
    mistakes: ['Lifting the chest high: keep it low and move only the arms.', 'Shrugging: keep your shoulders away from your ears.'],
    feel: 'Between the shoulder blades.',
  },
  'glute-bridge': {
    steps: ['Lie on your back with your knees bent and your feet flat, close to your hips.', 'Press through your heels and lift your hips.', 'Stop when your shoulders, hips and knees make one line.', 'Squeeze for a second, then lower slowly.'],
    mistakes: ['Arching the lower back at the top: stop at a straight line.', 'Feeling it mostly in the back of the thighs: move your feet a little closer.'],
    feel: 'Glutes.',
  },
  lunge: {
    steps: ['Stand tall, then take a long step forward.', 'Lower until your back knee is just above the floor.', 'Keep most of your weight on the front foot.', 'Push off the front foot and step back. Finish one side, then change.'],
    mistakes: ['Losing balance: step a little wider, as if on two rails.', 'Leaning far forward: keep your chest up.'],
    feel: 'Front of the thigh and glute of the front leg.',
  },
  plank: {
    steps: ['Put your forearms on the floor with your elbows under your shoulders.', 'Step your feet back and lift your hips to make one straight line.', 'Tighten your stomach and glutes.', 'Keep breathing until the time is up.'],
    mistakes: ['Hips sag or point up: ask someone to check, or look at your side in a mirror.', 'Holding your breath: count your breaths instead of the seconds.'],
    feel: 'The whole front of your stomach.',
  },
  'lying-leg-raise': {
    steps: ['Lie on your back with your legs straight and your hands beside you.', 'Press your lower back into the floor.', 'Lift your legs until they point at the ceiling.', 'Lower them slowly and stop before your back lifts off the floor.'],
    mistakes: ['Back arches on the way down: stop higher, or bend your knees.', 'Swinging the legs: take two seconds down.'],
    feel: 'Lower part of the stomach and front of the hips.',
  },
  crunch: {
    steps: ['Lie on your back with your knees bent and your feet flat.', 'Cross your arms on your chest or rest your fingertips by your ears.', 'Curl your shoulders off the floor, ribs toward hips.', 'Pause, then lower slowly.'],
    mistakes: ['Pulling on the neck: keep a gap between chin and chest.', 'Sitting all the way up: only your shoulders leave the floor.'],
    feel: 'Upper part of the stomach.',
  },
  'russian-twist': {
    steps: ['Sit with your knees bent and your heels on the floor.', 'Lean back until your stomach has to work, with a long back.', 'Turn your chest to one side, then to the other.', 'Each side counts as one rep.'],
    mistakes: ['Only the arms move: turn your ribs and shoulders.', 'Rounding the back: lean back less.'],
    feel: 'Sides of the stomach.',
  },
  'slow-lowering-chin-up': {
    steps: ['Use a chair or a small jump to start with your chin above the bar, palms facing you.', 'Hold for a second.', 'Lower yourself as slowly as you can, three to five seconds.', 'Step back up and repeat.'],
    mistakes: ['Dropping at the end: stay slow until your arms are straight.', 'Pulling yourself up: use the chair, save your strength for the way down.'],
    feel: 'Sides of the back and front of the arms.',
  },
  'chin-up': {
    steps: ['Hang from the bar with your palms facing you, hands about shoulder width apart.', 'Pull your shoulders down, away from your ears.', 'Pull until your chin is above the bar.', 'Lower all the way until your arms are straight.'],
    mistakes: ['Swinging or kicking: pause at the bottom of each rep.', 'Half reps: do fewer, all the way down.'],
    feel: 'Sides of the back and front of the arms.',
  },
  'pull-up': {
    steps: ['Hang from the bar with your palms facing away, hands wider than your shoulders.', 'Pull your shoulders down, away from your ears.', 'Drive your elbows down until your chin is above the bar.', 'Lower all the way until your arms are straight.'],
    mistakes: ['Reaching with the chin: bring your chest toward the bar.', 'Swinging: cross your ankles and tighten your stomach.'],
    feel: 'Sides of the back.',
  },
  'goblet-squat': {
    steps: ['Hold one dumbbell upright against your chest, both hands under the top end.', 'Stand with your feet about shoulder width apart.', 'Sit down between your knees with your chest up.', 'Push the floor away and stand up.'],
    mistakes: ['Dumbbell drifts forward: keep it touching your chest.', 'Upper back rounds: lift your chest before you go down.'],
    feel: 'Front of the thighs and glutes.',
  },
  'dumbbell-romanian-deadlift': {
    steps: ['Stand with a dumbbell in each hand, in front of your thighs.', 'Bend your knees a little and keep that bend.', 'Push your hips back and let the dumbbells slide down close to your legs.', 'Stop when the back of your thighs feels tight, then stand up.'],
    mistakes: ['It turns into a squat: hips go back, not down.', 'Back rounds: stop higher, where your back is still flat.'],
    feel: 'Back of the thighs and glutes.',
  },
  'one-arm-row': {
    steps: ['Put one knee on the bench and lean the hand of the same side on the raised back rest. No bench? Lean on a sturdy chair or table and keep both feet on the floor.', 'Hold the dumbbell in the other hand with your arm straight and your back flat.', 'Pull the dumbbell toward your hip.', 'Lower it slowly. Finish one side, then change.'],
    mistakes: ['Turning the body to lift: keep both shoulders level.', 'Pulling to the armpit: aim for your hip.'],
    feel: 'Side and upper part of the back.',
  },
  'dumbbell-bench-press': {
    steps: ['Lie on the bench with your feet flat on the floor and the dumbbells above your chest.', 'Pull your shoulder blades together and down.', 'Lower the dumbbells beside your chest.', 'Press them up until your arms are straight.'],
    mistakes: ['Elbows point straight out: bring them in a little.', 'Dumbbells drift toward the face: press straight up from your chest.'],
    feel: 'Chest, with help from the back of the arms.',
  },
  'incline-dumbbell-press': {
    steps: ['Raise the back of the bench to about 30 degrees and sit down with the dumbbells on your thighs.', 'Lean back and bring them to your shoulders.', 'Press up until your arms are straight above your shoulders.', 'Lower slowly beside your upper chest.'],
    mistakes: ['Bench too steep: it becomes a shoulder press.', 'Lower back arches a lot: keep your feet flat and your hips on the seat.'],
    feel: 'Upper chest and front of the shoulders.',
  },
  'dumbbell-shoulder-press': {
    steps: ['Stand or sit tall with the dumbbells beside your shoulders.', 'Tighten your stomach and glutes.', 'Press up until your arms are straight.', 'Lower to your shoulders with control.'],
    mistakes: ['Leaning back: use less weight and keep your ribs down.', 'Stopping halfway down: lower to shoulder height.'],
    feel: 'Shoulders and the back of the arms.',
  },
  'lateral-raise': {
    steps: ['Stand with the dumbbells at your sides and your elbows a little bent.', 'Lift your arms out to the sides, a little in front of you.', 'Stop at shoulder height.', 'Lower slowly.'],
    mistakes: ['Swinging: use a lighter pair.', 'Shrugging: keep your shoulders low.'],
    feel: 'Sides of the shoulders.',
  },
  'biceps-curl': {
    steps: ['Stand with the dumbbells at your sides, palms forward.', 'Keep your elbows beside your body.', 'Bend your arms and lift the dumbbells to your shoulders.', 'Lower slowly until your arms are straight.'],
    mistakes: ['Elbows move forward: keep them still.', 'Leaning back to lift: use less weight.'],
    feel: 'Front of the upper arms.',
  },
  'back-squat': {
    steps: ['Set the bar on the muscle at the top of your back, not on your neck, and step back.', 'Stand with your feet about shoulder width apart and take a breath.', 'Sit down with your knees following your toes until your thighs are at least level.', 'Push the floor away and stand up. Set the safety bars just below your lowest point.'],
    mistakes: ['Hips rise first: push your back into the bar on the way up.', 'Weight moves to the toes: keep the whole foot on the floor.'],
    feel: 'Front of the thighs and glutes.',
  },
  'barbell-bench-press': {
    steps: ['Lie with your eyes under the bar and your feet flat on the floor.', 'Hold the bar a little wider than your shoulders and pull your shoulder blades together.', 'Lower it to the middle of your chest.', 'Press up until your arms are straight. Use safety bars or ask someone to stand by.'],
    mistakes: ['Bouncing off the chest: touch and press.', 'Wrists bent back: keep the bar above your forearm.'],
    feel: 'Chest, with help from the shoulders and the back of the arms.',
  },
  'bent-over-row': {
    steps: ['Hold the bar a little wider than your shoulders and push your hips back.', 'Lean forward with a flat back and your arms straight.', 'Pull the bar to your stomach.', 'Lower it slowly without standing up.'],
    mistakes: ['Standing up a little more each rep: use less weight.', 'Back rounds: bend your knees more and lift your chest.'],
    feel: 'Middle and sides of the back.',
  },
  'overhead-press': {
    steps: ['Hold the bar at the top of your chest, hands just outside your shoulders.', 'Tighten your stomach and glutes.', 'Move your head back a little and press the bar straight up.', 'Bring your head through and lock your arms. Lower with control.'],
    mistakes: ['Leaning back: squeeze your glutes and use less weight.', 'Bar goes around the face: move your head, not the bar.'],
    feel: 'Shoulders and the back of the arms.',
  },
  deadlift: {
    steps: ['Stand with the bar above the middle of your feet.', 'Hold it just outside your legs, bend your knees until your shins touch it, and lift your chest.', 'Push the floor away and keep the bar close to your legs.', 'Stand tall, then push your hips back and lower it the same way.'],
    mistakes: ['Back rounds: lift your chest first, or raise the bar on blocks.', 'Bar drifts forward: keep it against your legs.'],
    feel: 'Glutes, back of the thighs and lower back.',
  },
};
