// Building the week: which moves, in which session, for how many sets.
import type { Equipment, Exercise, ExerciseId, Instant, Plan, PlanTemplate, Profile, Slot, TargetId } from '../contracts/types.ts';
import { exercise, EXERCISES, TARGET_MUSCLES } from '../content/exercises.ts';
import { capital, list } from './amounts.ts';
import { canDo, isLoaded } from './gear.ts';
import { counts, FEWEST_SETS, mainTargets, middle, MOST_REPS, MOST_SETS, rangeFor, restFor, secondsFor, secondsPerSet, SETUP, TARGETS, WEEKLY_SETS } from './goals.ts';

type Kind = 'full' | 'upper' | 'lower';
type Place = Slot | 'push-2' | 'pull-2';
type Entry = { id: ExerciseId; sets: number };
const LETTERS = ['A', 'B', 'C'];
const PLACES: Record<Kind, Place[]> = {
  full: ['squat', 'hinge', 'push', 'pull', 'single-leg', 'core', 'small', 'push-2', 'pull-2'],
  upper: ['push', 'pull', 'push-2', 'pull-2', 'small', 'core'],
  lower: ['squat', 'hinge', 'single-leg', 'core'],
};

const MAJOR: ReadonlySet<Place> = new Set(['squat', 'hinge', 'push', 'pull']);

/** Moves for a place, best first. `variant` 0 and 1 take turns so a week has more than one version of each movement. */
export function choices(place: Place, variant: 0 | 1, profile: Profile): ExerciseId[] {
  const novice = profile.experience === 'new';
  const pushUp: ExerciseId = novice ? 'hands-raised-push-up' : 'push-up';
  const pike: ExerciseId = novice ? pushUp : 'pike-push-up';
  const hang: ExerciseId = novice ? 'slow-lowering-chin-up' : profile.experience === 'regular' && variant === 1 ? 'pull-up' : 'chin-up';
  const strong = profile.goal === 'strength';
  const flat: ExerciseId[] = ['barbell-bench-press', 'dumbbell-bench-press', pushUp];
  const overhead: ExerciseId[] = ['overhead-press', 'dumbbell-shoulder-press', pike];
  switch (place) {
    case 'squat': return variant === 0 || strong ? ['back-squat', 'goblet-squat', 'squat'] : ['goblet-squat', 'back-squat', 'squat'];
    case 'hinge': return (variant === 0) === strong ? ['deadlift', 'dumbbell-romanian-deadlift', 'glute-bridge'] : ['dumbbell-romanian-deadlift', 'deadlift', 'glute-bridge'];
    case 'push': return variant === 0 ? flat : overhead;
    case 'push-2': return variant === 0 ? ['incline-dumbbell-press', ...overhead] : ['incline-dumbbell-press', ...flat];
    case 'pull': return variant === 0 ? ['bent-over-row', 'one-arm-row', hang, 'floor-w-raise'] : [hang, 'one-arm-row', 'bent-over-row', 'floor-w-raise'];
    case 'pull-2': return variant === 0 ? [hang, 'one-arm-row'] : ['one-arm-row', 'bent-over-row'];
    case 'single-leg': return ['lunge'];
    case 'core': return variant === 0 ? ['plank'] : [profile.experience === 'regular' ? 'lying-leg-raise' : 'crunch'];
    case 'small': return variant === 0 ? ['lateral-raise', 'biceps-curl'] : ['biceps-curl', 'lateral-raise'];
  }
}

const shapes = (days: Profile['daysPerWeek']): { name: string; kind: Kind; variant: 0 | 1 }[] => days === 4
  ? [{ name: 'Upper body A', kind: 'upper', variant: 0 }, { name: 'Lower body A', kind: 'lower', variant: 0 }, { name: 'Upper body B', kind: 'upper', variant: 1 }, { name: 'Lower body B', kind: 'lower', variant: 1 }]
  : LETTERS.slice(0, days).map((letter, i) => ({ name: `Full body ${letter}`, kind: 'full', variant: (i % 2) as 0 | 1 }));

const order = (e: Exercise): number => ['squat', 'hinge', 'push', 'pull', 'single-leg', 'core', 'small'].indexOf(e.slot);
const entrySeconds = (id: ExerciseId, sets: number, profile: Profile): number => {
  const e = exercise(id);
  return secondsFor(e, sets, middle(rangeFor(e, profile.goal)), restFor(e, profile.goal));
};
const setSeconds = (id: ExerciseId, profile: Profile): number => {
  const e = exercise(id);
  return secondsPerSet(e, middle(rangeFor(e, profile.goal)), restFor(e, profile.goal));
};
export const templateSeconds = (t: { exercises: Entry[] }, profile: Profile): number => t.exercises.reduce((n, x) => n + entrySeconds(x.id, x.sets, profile), 0);

function weekly(templates: readonly { exercises: Entry[] }[]): Record<TargetId, number> {
  const sum = Object.fromEntries(TARGETS.map((t) => [t, 0])) as Record<TargetId, number>;
  for (const t of templates) for (const x of t.exercises) for (const target of TARGETS) sum[target] += x.sets * counts(exercise(x.id), target);
  return sum;
}

function fill(profile: Profile, equipment: Equipment): PlanTemplate[] {
  const able = new Set(EXERCISES.map((e) => e.id).filter((id) => canDo(id, equipment)));
  const wanted = WEEKLY_SETS[profile.goal];
  const budget = profile.minutes * 60;
  const week = shapes(profile.daysPerWeek).map((shape) => ({ ...shape, exercises: [] as Entry[] }));
  const missing = (id: ExerciseId): number => {
    const targets = mainTargets(exercise(id));
    return Math.max(0, ...targets.map((target) => wanted - week.reduce((n, t) => n + t.exercises.reduce((m, x) => m + x.sets * counts(exercise(x.id), target), 0), 0)));
  };
  const pick = (place: Place, t: (typeof week)[number]): ExerciseId | null => {
    const id = choices(place, t.variant, profile).find((x) => able.has(x) && !t.exercises.some((y) => y.id === x));
    return id && templateSeconds(t, profile) + entrySeconds(id, FEWEST_SETS, profile) <= budget ? id : null;
  };
  const uses = (slot: Slot) => week.reduce((n, t) => n + t.exercises.filter((x) => exercise(x.id).slot === slot).length, 0);
  // First the four big patterns, two sets each, in every session with room. In short sessions the one used least this week
  // comes first, then the one whose muscles are furthest behind.
  for (const t of week) {
    const open = PLACES[t.kind].filter((p) => MAJOR.has(p));
    for (;;) {
      let best: { place: Place; id: ExerciseId; rank: number } | null = null;
      for (const place of open) {
        const id = pick(place, t);
        const rank = id ? missing(id) - 100 * uses(place as Slot) : 0;
        if (id && (!best || rank > best.rank)) best = { place, id, rank };
      }
      if (!best) break;
      t.exercises.push({ id: best.id, sets: FEWEST_SETS });
      open.splice(open.indexOf(best.place), 1);
    }
  }
  // Then the other moves, only where a weekly target still needs them, in the session that is shortest so far.
  const add = (places: readonly Place[]) => {
    const open = week.map((t) => PLACES[t.kind].filter((p) => places.includes(p)));
    for (;;) {
      let best: { n: number; place: Place; id: ExerciseId; need: number; time: number } | null = null;
      for (const [n, t] of week.entries()) for (const place of open[n]!) {
        const id = pick(place, t);
        const need = id ? missing(id) : 0;
        const time = templateSeconds(t, profile);
        if (id && need > 0 && (!best || need > best.need || (need === best.need && time < best.time))) best = { n, place, id, need, time };
      }
      if (!best) return;
      week[best.n]!.exercises.push({ id: best.id, sets: FEWEST_SETS });
      open[best.n]!.splice(open[best.n]!.indexOf(best.place), 1);
    }
  };
  // More sets, one at a time, where most is missing.
  const grow = (most: number) => {
    for (;;) {
      let best: { x: Entry; need: number; time: number } | null = null;
      for (const t of week) {
        const time = templateSeconds(t, profile);
        for (const x of t.exercises) {
          if (x.sets >= most || time + setSeconds(x.id, profile) > budget) continue;
          const need = missing(x.id);
          if (need > 0 && (!best || need > best.need || (need === best.need && (x.sets < best.x.sets || (x.sets === best.x.sets && time < best.time))))) best = { x, need, time };
        }
      }
      if (!best) return;
      best.x.sets++;
    }
  };
  add(['single-leg', 'core']);
  grow(3);
  add(['push-2', 'pull-2', 'small']);
  grow(MOST_SETS);
  // Arms are not a weekly target. With muscle as the goal, a curl uses time that is left.
  if (profile.goal === 'muscle') for (const t of week) {
    if (t.kind === 'lower' || t.exercises.some((x) => x.id === 'biceps-curl') || !able.has('biceps-curl')) continue;
    if (templateSeconds(t, profile) + entrySeconds('biceps-curl', FEWEST_SETS, profile) <= budget) t.exercises.push({ id: 'biceps-curl', sets: FEWEST_SETS });
  }
  return week.map(({ name, exercises }) => ({ name, exercises: exercises.sort((a, b) => order(exercise(a.id)) - order(exercise(b.id))) }));
}

const short = (templates: PlanTemplate[], wanted: number): TargetId[] => {
  const have = weekly(templates);
  return TARGETS.filter((t) => have[t] < wanted);
};
const DAYS = { 3: 'a third day', 4: 'a fourth day' } as const;

/** Says what the plan does not reach, and what would really help: every suggestion is tried out first. */
function notesFor(profile: Profile, equipment: Equipment, templates: PlanTemplate[]): string[] {
  const wanted = WEEKLY_SETS[profile.goal];
  const missing = short(templates, wanted);
  const have = weekly(templates);
  const notes: string[] = [];
  const name = (t: TargetId) => TARGET_MUSCLES[t].name.toLowerCase();
  if (missing.length > 0) {
    const gap = (p: Profile, e: Equipment) => { const w = weekly(fill(p, e)); return missing.reduce((n, t) => n + Math.max(0, wanted - w[t]), 0); };
    const now = gap(profile, equipment);
    const helps: { text: string; left: number }[] = [];
    for (const minutes of [30, 45, 60] as const) if (minutes > profile.minutes) helps.push({ text: `${minutes} minutes a session`, left: gap({ ...profile, minutes }, equipment) });
    for (const days of [3, 4] as const) if (days > profile.daysPerWeek) helps.push({ text: DAYS[days], left: gap({ ...profile, daysPerWeek: days }, equipment) });
    const full = helps.find((h) => h.left === 0);
    const closer = helps.filter((h) => h.left < now).sort((a, b) => a.left - b.left)[0];
    const reach = list(missing.map((t) => `${name(t)} ${have[t]}`));
    const goal = `This plan does not reach ${wanted} sets a week for every muscle. It gives ${reach}.`;
    notes.push(full ? `${goal} ${capital(full.text)} would fix it.` : closer ? `${goal} ${capital(closer.text)} would bring it closer.` : `${goal} More time would not change that with this equipment.`);
  }
  const uses = (id: ExerciseId) => templates.some((t) => t.exercises.some((x) => x.id === id));
  if (uses('floor-w-raise') && !templates.some((t) => t.exercises.some((x) => exercise(x.id).slot === 'pull' && x.id !== 'floor-w-raise')))
    notes.push(`Floor W-raises train the back only lightly. A pull-up bar or a dumbbell would fill the gap.`);
  return notes;
}

export function makePlan(profile: Profile, equipment: Equipment, now: Instant): Plan {
  const templates = fill(profile, equipment);
  const have = weekly(templates);
  const wanted = WEEKLY_SETS[profile.goal];
  return {
    createdAt: now, templates, notes: notesFor(profile, equipment, templates),
    targets: Object.fromEntries(TARGETS.map((t) => [t, { wanted, planned: have[t] }])) as Plan['targets'],
  };
}

/** Beginners start at 60 percent of the weekly target and gain one set per muscle a week. Everyone else does the full plan.
 *  0 means the exercise joins in a later week. */
export function setsThisWeek(plan: Plan, profile: Profile, sessionsDone: number): number[][] {
  const week = plan.templates.map((t) => ({ exercises: t.exercises.map((x) => ({ ...x })) }));
  const weeks = Math.floor(sessionsDone / plan.templates.length);
  const full = WEEKLY_SETS[profile.goal];
  const now = Math.ceil((full * 6) / 10) + weeks;
  if (profile.experience === 'new' && now < full) {
    const spare = (x: Entry, sets: number) => { const have = weekly(week); return mainTargets(exercise(x.id)).every((m) => have[m] - sets >= now); };
    for (;;) {
      let best: Entry | null = null;
      for (const t of week) for (const x of t.exercises) {
        if (x.sets <= FEWEST_SETS || (best && x.sets < best.sets)) continue;
        if (spare(x, 1)) best = x;
      }
      if (!best) break;
      best.sets--;
    }
    // The four big patterns stay from day one; the rest can wait when the muscle already has enough.
    for (const t of week) for (const x of [...t.exercises].reverse()) {
      const e = exercise(x.id);
      const only = MAJOR.has(e.slot) && t.exercises.filter((y) => y.sets > 0 && exercise(y.id).slot === e.slot).length === 1;
      if (!only && spare(x, x.sets)) x.sets = 0;
    }
  }
  return week.map((t) => t.exercises.map((x) => x.sets));
}

/** How many sets each exercise of a template may grow to, so that the session stays within five minutes of its usual length.
 *  Counts bodyweight moves at the reps they will reach later on. */
export function roomToGrow(plan: Plan, profile: Profile, template: number): number[] {
  const t = plan.templates[template]!;
  const later = (id: ExerciseId): number => {
    const e = exercise(id);
    const range = rangeFor(e, profile.goal);
    const reps = isLoaded(e) ? middle(range) : e.measure === 'seconds' || e.harder ? range.high : MOST_REPS;
    return secondsPerSet(e, reps, restFor(e, profile.goal));
  };
  let spare = (profile.minutes + 5) * 60 - t.exercises.reduce((n, x) => n + x.sets * later(x.id) + SETUP, 0);
  const most = t.exercises.map((x) => x.sets);
  for (let grew = true; grew;) {
    grew = false;
    t.exercises.forEach((x, i) => {
      const cost = later(x.id);
      if (most[i]! < MOST_SETS && spare >= cost) { most[i]!++; spare -= cost; grew = true; }
    });
  }
  return most;
}
