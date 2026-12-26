// From a place in the plan to today's prescription.
import type { Day, Equipment, ExerciseId, Prescription, SessionItem, Snapshot } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { bodyweight, nextVersion } from './bodyweight.ts';
import { canDo, isLoaded } from './gear.ts';
import { FEWEST_SETS, MOST_SETS, sameWork } from './goals.ts';
import { begun, working } from './log.ts';
import { choices, roomToGrow, setsThisWeek } from './plan.ts';
import type { Context } from './progress.ts';
import { weighted } from './weighted.ts';

export const sessionsDone = (s: Snapshot): number => s.sessions.filter((q) => q.status === 'done').length;
/** The template after the last one that was started. Missed sessions stay next in line. */
export const nextTemplate = (s: Snapshot): number => {
  const last = begun(s).at(-1);
  return last ? (last.template + 1) % s.plan.templates.length : 0;
};

/** The easier and harder versions an entry of the plan may turn into. */
function versionsOf(s: Snapshot, id: ExerciseId, template: number): Set<ExerciseId> {
  const versions = new Set<ExerciseId>([id]);
  const here = new Set(s.plan.templates[template]!.exercises.map((x) => x.id));
  for (let e = exercise(id); e.easier && !here.has(e.easier); e = exercise(e.easier)) versions.add(e.easier);
  for (let e = exercise(id); e.harder && !here.has(e.harder); e = exercise(e.harder)) {
    // Pike push-ups train the shoulders, not the chest. They take only every other push-up session, so the chest keeps its work.
    if (!sameWork(e, exercise(e.harder!))) {
      const turns = s.plan.templates.map((t, i) => ({ i, has: t.exercises.some((x) => x.id === id) })).filter((t) => t.has);
      const planned = s.plan.templates.some((t) => t.exercises.some((x) => x.id === e.harder));
      if (planned || turns.findIndex((t) => t.i === template) % 2 === 0) break;
    }
    versions.add(e.harder);
  }
  return versions;
}
const placesOf = (s: Snapshot, id: ExerciseId): Set<number> =>
  new Set(s.plan.templates.flatMap((t, i) => (t.exercises.some((x) => x.id === id) ? [i] : [])));
/** The version this move of the plan is at: the one done last. A version for other muscles (pike push-up) belongs to its own session. */
function versionNow(s: Snapshot, id: ExerciseId, template: number, versions: ReadonlySet<ExerciseId>): ExerciseId {
  let here: ExerciseId | null = null;
  let together: ExerciseId | null = null;
  let anywhere: ExerciseId | null = null;
  const places = placesOf(s, id);
  for (const q of begun(s)) for (const it of q.items) {
    const x = it.prescription.exerciseId;
    if (!versions.has(x) || working(it).length === 0) continue;
    anywhere = x;
    if (places.has(q.template)) together = x;
    if (q.template === template) here = x;
  }
  if (here && together && !sameWork(exercise(here), exercise(together))) return here;
  return together ?? anywhere ?? id;
}

function decide(s: Snapshot, id: ExerciseId, today: Day, ctx: Context): Prescription {
  if (isLoaded(exercise(id))) return weighted(s, id, today, ctx);
  const move = nextVersion(s, id, today, ctx);
  return bodyweight(s, move.id, today, ctx, move.reason);
}

/** The items of one session of the plan. `done` is how many sessions will have been finished before it. */
export function itemsFor(s: Snapshot, template: number, today: Day, done: number): SessionItem[] {
  const sets = setsThisWeek(s.plan, s.profile, done)[template]!;
  const most = roomToGrow(s.plan, s.profile, template);
  const items: SessionItem[] = [];
  s.plan.templates[template]!.exercises.forEach((x, i) => {
    if (sets[i] === 0) return;
    const versions = versionsOf(s, x.id, template);
    let id: ExerciseId | null = versionNow(s, x.id, template, versions);
    if (!canDo(id, s.equipment)) id = replacement(s, id, s.equipment, new Set(items.map((it) => it.prescription.exerciseId)));
    if (!id) return;
    const prescription = decide(s, id, today, { sets: sets[i]!, most: most[i]!, versions, template, places: placesOf(s, x.id) });
    if (!items.some((it) => it.prescription.exerciseId === prescription.exerciseId)) items.push({ prescription, results: [] });
  });
  return items;
}

/** One exercise by itself: as its next place in the plan would ask for it. */
export function prescribeOn(s: Snapshot, id: ExerciseId, today: Day): Prescription {
  const first = nextTemplate(s);
  const count = s.plan.templates.length;
  let fallback: Context | null = null;
  for (let k = 0; k < count; k++) {
    const template = (first + k) % count;
    for (const [i, x] of s.plan.templates[template]!.exercises.entries()) {
      const versions = versionsOf(s, x.id, template);
      const now = versionNow(s, x.id, template, versions);
      if (!versions.has(id) || (now !== id && fallback)) continue;
      const sets = Math.max(FEWEST_SETS, setsThisWeek(s.plan, s.profile, sessionsDone(s) + k)[template]![i]!);
      const context: Context = { sets, most: roomToGrow(s.plan, s.profile, template)[i]!, versions, template, places: placesOf(s, x.id) };
      if (now === id) return decide(s, id, today, context);
      fallback = context;
    }
  }
  return decide(s, id, today, fallback ?? alone(s, id));
}
const alone = (s: Snapshot, id: ExerciseId): Context => ({ sets: s.profile.experience === 'new' ? FEWEST_SETS : 3, most: MOST_SETS, versions: new Set([id]), template: null, places: new Set() });

/** An exercise that is not in the plan's session, with a given number of sets. */
export const extraItem = (s: Snapshot, id: ExerciseId, sets: number, today: Day): SessionItem =>
  ({ prescription: isLoaded(exercise(id)) ? weighted(s, id, today, { ...alone(s, id), sets, most: sets }) : bodyweight(s, id, today, { ...alone(s, id), sets, most: sets }), results: [] });

/** The same kind of movement with other equipment, closest muscles first. */
export function replacement(s: Snapshot, id: ExerciseId, equipment: Equipment, taken: ReadonlySet<ExerciseId>): ExerciseId | null {
  const e = exercise(id);
  const variant = e.slot === 'push' ? (e.main.includes('chest') ? 0 : 1) : e.id === 'pull-up' || e.id === 'chin-up' || e.id === 'slow-lowering-chin-up' ? 1 : 0;
  return choices(e.slot, variant, s.profile).find((x) => x !== id && !taken.has(x) && canDo(x, equipment)) ?? null;
}
