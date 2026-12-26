// The example person for "Look around". Fictional. The numbers come from the engine itself: every workout is prescribed,
// lifted by a made-up body with a fixed strength, and recorded, for eight weeks.
import type { Day, Equipment, ExerciseId, Instant, Profile, Session, SessionItem, SetResult, Snapshot, Weight } from '../contracts/types.ts';
import { DEFAULT_SETTINGS } from '../contracts/store.ts';
import { exercise } from '../content/exercises.ts';
import { massOf } from './amounts.ts';
import { addDays, dayOf, daysBetween, instantOn } from './days.ts';
import { makePlan } from './plan.ts';
import { rebuild } from './rebuild.ts';
import { finish, upcomingOn } from './schedule.ts';
import { nextSet } from './sets.ts';

const kg = (value: number): Weight => ({ value, unit: 'kg' });
const PROFILE: Profile = { goal: 'muscle', daysPerWeek: 3, minutes: 45, experience: 'some', unit: 'kg', body: 'female', known: { 'back-squat': kg(40), 'barbell-bench-press': kg(30), deadlift: kg(50), 'dumbbell-romanian-deadlift': kg(16), 'one-arm-row': kg(14) } };
const EQUIPMENT: Equipment = {
  dumbbells: Array.from({ length: 14 }, (_, i) => ({ weight: kg(2 + 2 * i), count: 2 as const })), bench: 'adjustable', pullUpBar: false,
  barbell: { bar: kg(20), plates: [1.25, 2.5, 5, 10, 15, 20].map((value) => ({ weight: kg(value), pairs: 1 })) },
};
/** What this person can lift once at the start, in kg; bodyweight moves in reps, holds in seconds. */
const STRENGTH: Partial<Record<ExerciseId, number>> = {
  'back-squat': 62, 'barbell-bench-press': 45, deadlift: 80, 'dumbbell-romanian-deadlift': 27, 'goblet-squat': 30, 'one-arm-row': 24,
  'bent-over-row': 46, 'overhead-press': 32, 'dumbbell-shoulder-press': 15, 'incline-dumbbell-press': 18, 'lateral-raise': 9, 'biceps-curl': 12,
  lunge: 15, plank: 34, crunch: 13, 'lying-leg-raise': 11, 'push-up': 12, 'russian-twist': 16,
};
const WEEKLY_GAIN = 0.022;
/** Good and bad days, in a fixed order. */
const FORM = [1, 1.02, 0.98, 1.01, 1.03, 0.97, 1, 1.02];
const DAYS = 56;
// What happens on the way, counted in days from the start.
const MISSED = 9;
const AWAY = { from: 27, to: 37 };
const SHORT = 44;
const OWN_CHOICE = 16;

function lift(id: ExerciseId, weight: Weight | null, target: number, set: number, week: number, form: number): Pick<SetResult, 'done' | 'left'> {
  const e = exercise(id);
  const ability = (STRENGTH[id] ?? 14) * (1 + WEEKLY_GAIN * week) * form * (1 - 0.02 * set);
  const most = Math.max(1, Math.floor(weight ? 30 * (ability / (massOf(weight) / massOf(kg(1))) - 1) : ability));
  const done = Math.min(target, Math.max(1, most - (set % 2)));
  return e.measure === 'seconds' ? { done: Math.min(target, most), left: null } : { done, left: Math.min(4, most - done) as 0 | 1 | 2 | 3 | 4 };
}

function train(item: SessionItem, week: number, form: number, start: Instant): { item: SessionItem; end: Instant } {
  let it = item;
  let now = start;
  for (;;) {
    const next = nextSet(it, EQUIPMENT);
    if (next.kind === 'finished') return { item: it, end: now };
    const finding = next.kind === 'find';
    const p = it.prescription;
    const target = finding ? 8 : p.weight ? p.required : p.amount.to ?? p.target.high;
    const n = it.results.length;
    now += (n === 0 ? 60 : p.restSeconds) * 1000 + 40_000;
    it = { ...it, results: [...it.results, { weight: next.weight, ...lift(p.exerciseId, next.weight, target, finding ? 0 : n, week, form), at: now, ...(finding ? { finding: true } : {}) }] };
  }
}

function run(first: Day, today: Day): { s: Snapshot; due: boolean } {
  const begin = instantOn(first, 9, 0);
  let s: Snapshot = { profile: PROFILE, equipment: EQUIPMENT, plan: makePlan(PROFILE, EQUIPMENT, begin), sessions: [], moved: {}, carry: [], settings: { ...DEFAULT_SETTINGS } };
  let missed = false;
  let shortened = false;
  let chosen = false;
  const length = daysBetween(first, today);
  for (let n = 0; n < length; n++) {
    const day = addDays(first, n);
    const next = upcomingOn(s, day, 1)[0]!;
    if (next.day > day) { n += daysBetween(day, next.day) - 1; continue; }
    if ((n >= AWAY.from && n < AWAY.to) || next.day !== day) continue;
    if (n >= MISSED && !missed) { missed = true; continue; }
    const start = instantOn(day, 18, (n * 7) % 30);
    let session: Session = next;
    if (n >= SHORT && !shortened) {
      shortened = true;
      const changed = rebuild(s, session, { kind: 'time', minutes: 30 }, start);
      session = { ...session, items: changed.items, before: session.items, carryBefore: s.carry };
      s = { ...s, carry: changed.carry };
    }
    const own = chosen || n < OWN_CHOICE ? -1 : session.items.findIndex((it) => it.prescription.exerciseId === 'goblet-squat' && it.prescription.weight);
    if (own >= 0) {
      chosen = true;
      session = { ...session, items: session.items.map((it, i) => (i === own ? { ...it, override: kg(it.prescription.weight!.value + 2) } : it)) };
    }
    let now = start;
    const items = session.items.map((it) => { const r = train(it, n / 7, FORM[s.sessions.length % FORM.length]!, now); now = r.end; return r.item; });
    s = finish({ ...s, sessions: [...s.sessions, { ...session, status: 'active', startedAt: start, items }] }, session.id, now + 60_000);
  }
  return { s, due: upcomingOn(s, today, 1)[0]!.day === today };
}

/** Eight weeks up to yesterday, started on the day that makes a session due today. */
export function example(now: Instant): Snapshot {
  const today = dayOf(now);
  for (let extra = 0; ; extra++) {
    const { s, due } = run(addDays(today, -DAYS - extra), today);
    if (due || extra === 6) return s;
  }
}
