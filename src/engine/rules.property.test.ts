// Random people, random equipment, random effort. What has to hold for everyone.
import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import type { Equipment, ExerciseId, Prescription, Profile, Session, SessionItem, SetResult, Snapshot, Weight } from '../contracts/types.ts';
import { exercise, EXERCISES } from '../content/exercises.ts';
import { massOf } from './amounts.ts';
import { engine } from './index.ts';
import { at, FORBIDDEN, total } from './testkit.ts';

const DAY = 864e5;
const unit = fc.constantFrom('kg' as const, 'lb' as const);
const weight = (min: number, max: number): fc.Arbitrary<Weight> => fc.record({ value: fc.integer({ min: min * 4, max: max * 4 }).map((n) => n / 4), unit });
const dumbbells: fc.Arbitrary<Equipment['dumbbells']> = fc.oneof(
  fc.constant<Equipment['dumbbells']>([]),
  fc.array(fc.record({ weight: weight(1, 45), count: fc.constantFrom(1 as const, 2 as const) }), { maxLength: 6 }),
  fc.record({ from: fc.integer({ min: 1, max: 10 }), step: fc.constantFrom(1, 2, 2.5, 5, 10), n: fc.integer({ min: 1, max: 14 }), unit }).map((d) =>
    Array.from({ length: d.n }, (_, i) => ({ weight: { value: d.from + i * d.step, unit: d.unit }, count: 2 as const }))),
);
const barbell: fc.Arbitrary<Equipment['barbell']> = fc.oneof(
  fc.constant(null),
  fc.record({ bar: weight(5, 25), plates: fc.array(fc.record({ weight: weight(0.25, 25), pairs: fc.integer({ min: 0, max: 3 }) }), { maxLength: 6 }) }),
  fc.constant({ bar: { value: 20, unit: 'kg' as const }, plates: [1.25, 2.5, 5, 10, 15, 20].map((value) => ({ weight: { value, unit: 'kg' as const }, pairs: value === 20 ? 3 : 1 })) }),
  fc.constant({ bar: { value: 45, unit: 'lb' as const }, plates: [2.5, 5, 10, 25, 35, 45].map((value) => ({ weight: { value, unit: 'lb' as const }, pairs: value === 45 ? 3 : 1 })) }),
);
const equipment: fc.Arbitrary<Equipment> = fc.record({ dumbbells, barbell, bench: fc.constantFrom('none', 'flat', 'adjustable'), pullUpBar: fc.boolean() });
const profile: fc.Arbitrary<Profile> = fc.record({
  goal: fc.constantFrom('strength', 'muscle', 'fitness'), daysPerWeek: fc.constantFrom(2, 3, 4), minutes: fc.constantFrom(20, 30, 45, 60),
  experience: fc.constantFrom('new', 'some', 'regular'), unit, body: fc.constantFrom('male', 'female'),
  known: fc.dictionary(fc.constantFrom(...EXERCISES.map((e) => e.id)), weight(1, 120), { maxKeys: 5 }) as fc.Arbitrary<Profile['known']>,
});
const START = fc.integer({ min: at('2025-01-01'), max: at('2027-12-31') });

/** Deterministic noise. */
const dice = (seed: number) => { let x = (seed % 2147483646) + 1; return (n: number) => (x = (x * 48271) % 2147483647) % n; };

type Lifter = (e: ExerciseId, load: number, set: number) => { done: number; left: SetResult['left'] };
/** Someone with a real strength level per exercise, some progress, and good and bad days. */
const lifter = (seed: number, gain: number): { lift: Lifter; day: () => void } => {
  const roll = dice(seed);
  const base = new Map<ExerciseId, number>();
  let grown = 1;
  let form = 1;
  return {
    day: () => { grown *= 1 + gain; form = 0.92 + roll(17) / 100; },
    lift: (id, load, set) => {
      const e = exercise(id);
      if (!base.has(id)) base.set(id, e.load === 'none' || e.load === 'bar' ? 6 + roll(20) : (e.load === 'barbell' ? 30 + roll(110) : 8 + roll(35)));
      const ability = base.get(id)! * grown * form * (1 - set * 0.03);
      const max = Math.max(0, Math.floor(load === 0 ? (e.measure === 'seconds' ? ability * 3 : ability) : 30 * (ability / load - 1)));
      const left = Math.min(4, [0, 1, 2, 2, 3, 4][roll(6)]!, max) as 0 | 1 | 2 | 3 | 4;
      const done = Math.min(load === 0 ? 40 : 15, max - left);
      return e.measure === 'seconds' ? { done: Math.min(max, 60), left: null } : { done: Math.max(0, done), left: Math.min(4, max - Math.max(0, done)) as 0 | 1 | 2 | 3 | 4 };
    },
  };
};
const kilos = (w: Weight | null) => (w ? massOf(w) / 1e10 : 0);
/** Trains one exercise the way the Train screen does it: ask, lift, record. */
function trainItem(item: SessionItem, eq: Equipment, lift: Lifter, now: number): SessionItem {
  let it = item;
  for (let n = 0; n < 20; n++) {
    const next = engine.nextSet(it, eq);
    if (next.kind === 'finished') return it;
    const finding = next.kind === 'find';
    const target = it.prescription.required;
    const r = lift(it.prescription.exerciseId, kilos(next.weight), n);
    const spare = finding ? Math.max(0, r.done - 8) : Math.max(0, r.done - target);
    it = { ...it, results: [...it.results, { weight: next.weight, done: r.done - spare, left: r.left === null ? null : Math.min(4, r.left + spare) as 0 | 1 | 2 | 3 | 4, at: now + n * 120_000, ...(finding ? { finding: true } : {}) }] };
  }
  throw new Error(`endless exercise ${it.prescription.exerciseId}`);
}
function trainDay(s: Snapshot, session: Session, lift: Lifter, now: number): Snapshot {
  const active: Session = { ...session, status: 'active', startedAt: now, items: session.items.map((it, i) => trainItem(it, s.equipment, lift, now + i * 600_000)) };
  return engine.finish({ ...s, sessions: [...s.sessions.filter((q) => q.id !== session.id), active] }, active.id, now + 3_000_000);
}

function check(s: Snapshot, p: Prescription) {
  const where = JSON.stringify(p);
  const e = exercise(p.exerciseId);
  if (p.amount.from !== null) expect(total(p), where).toBe(p.amount.to);
  for (const n of [p.amount.from, p.amount.to, ...p.reasons.map((r) => r.delta)]) if (n !== null) expect(Math.round(n * 100) / 100, where).toBe(n);
  if (p.weight) {
    const own = engine.weightsFor(e.id, s.equipment);
    expect(own, where).toContainEqual(p.weight);
    if (e.load === 'barbell') expect(engine.platesFor(p.weight, s.equipment), where).not.toBeNull();
    if (!p.finding) expect(p.amount, where).toMatchObject({ to: p.weight.value, unit: p.weight.unit });
  } else if (p.amount.to !== null) expect(p.amount.to, where).toBeGreaterThan(0);
  expect(p.required, where).toBeGreaterThanOrEqual(p.target.high);
  expect(p.target.low, where).toBeLessThanOrEqual(p.target.high);
  expect(p.sets, where).toBeGreaterThanOrEqual(2);
  expect(p.sets, where).toBeLessThanOrEqual(4);
  expect(p.reasons.length, where).toBeGreaterThan(0);
  for (const text of [p.headline, ...p.reasons.flatMap((r) => [r.title, r.detail])]) {
    expect(text, where).not.toMatch(FORBIDDEN);
    expect(text, where).toMatch(/^[A-Z0-9]/);
  }
  if (p.reasons.some((r) => r.code === 'time-away') && p.amount.from !== null) expect(p.amount.to!, where).toBeLessThanOrEqual(p.amount.from);
  const [ready, easy] = [p.reasons.find((r) => r.code === 'ready'), p.reasons.find((r) => r.code === 'easy')];
  if (ready && easy && p.weight) expect(Math.round((ready.delta + easy.delta) * 100) * 100, where).toBeLessThanOrEqual(Math.round(p.amount.from! * 100) * 10);
}
const freeze = <T>(x: T): T => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };

describe('for everyone', () => {
  test('30 weeks of training: reasons add up, weights can be made, texts are clean, sessions stay near their length', async () => {
    await fc.assert(fc.property(profile, equipment, START, fc.integer({ min: 1, max: 1e9 }), (who, own, start, seed) => {
      let s = freeze(engine.newSnapshot(who, own, start));
      for (const note of s.plan.notes) expect(note).not.toMatch(FORBIDDEN);
      const roll = dice(seed);
      const { lift, day } = lifter(seed, 0.002);
      for (let d = 0, now = start; d < 210; d++, now += DAY) {
        if (roll(60) === 0) { d += 15 + roll(20); now = start + d * DAY; }
        const session = engine.dueToday(s, now);
        if (!session || roll(8) === 0) continue;
        const extra = session.items.some((it) => it.prescription.finding) ? 30 : 17;
        for (const it of session.items) check(s, it.prescription);
        expect(engine.minutesOf(session.items), JSON.stringify(who)).toBeLessThanOrEqual(who.minutes + extra);
        expect(new Set(session.items.map((it) => it.prescription.exerciseId)).size).toBe(session.items.length);
        day();
        s = freeze(trainDay(s, session, lift, now));
      }
    }), { numRuns: 30 });
  }, 60_000);

  test('the same input gives the same output', async () => {
    await fc.assert(fc.property(profile, equipment, START, (who, own, start) => {
      const make = () => { const s = engine.newSnapshot(who, own, start); return [s, engine.upcoming(s, start, 5), engine.weeks(s, start, 3)]; };
      expect(JSON.stringify(make())).toBe(JSON.stringify(make()));
    }), { numRuns: 60 });
  }, 30_000);

  test('a person whose strength never changes settles on one weight or version everywhere', async () => {
    const ids = EXERCISES.map((e) => e.id);
    await fc.assert(fc.property(profile, equipment, fc.integer({ min: 1, max: 1e9 }), (who, own, seed) => {
      let s = engine.newSnapshot(who, own, at('2026-01-05'));
      // Any fixed answer per weight, sensible or not.
      const lift: Lifter = (x, load) => { const roll = dice(seed + Math.round(load * 100) * 7919 + ids.indexOf(x) * 104729); roll(9); return { done: 1 + roll(35), left: exercise(x).measure === 'seconds' ? null : ([0, 2, 3, 4] as const)[roll(4)]! }; };
      /** All versions of a move, nearest first. */
      const chain = (x: ExerciseId): Set<ExerciseId> => {
        const all = new Set([x]);
        for (const y of all) for (const z of [exercise(y).easier, exercise(y).harder]) if (z) all.add(z);
        return all;
      };
      const paths = new Map<string, string[]>();
      for (let i = 0, now = at('2026-01-05'); i < 120; i++, now += 3 * DAY) {
        const session = engine.upcoming(s, now, 1)[0]!;
        session.items.forEach(({ prescription: p }) => {
          const planned = s.plan.templates[session.template]!.exercises.map((x) => x.id);
          const place = `${session.template} ${[...chain(p.exerciseId)].find((x) => planned.includes(x))}`;
          paths.set(place, [...(paths.get(place) ?? []), `${p.exerciseId} ${p.weight?.value ?? ''}`]);
        });
        s = trainDay(s, { ...session, day: engine.dayOf(now) }, lift, now);
      }
      for (const [place, path] of paths) expect(new Set(path.slice(-5)).size, `${place}: ${path.join(' > ')}`).toBe(1);
    }), { numRuns: 25 });
  }, 60_000);

  test('any change of the day: never longer than asked, nothing lost without a word', async () => {
    await fc.assert(fc.property(profile, equipment, START, fc.oneof(
      fc.constantFrom(10, 20, 30, 45).map((minutes) => ({ kind: 'time' as const, minutes: minutes as 10 | 20 | 30 | 45 })),
      equipment.map((e) => ({ kind: 'equipment' as const, equipment: e })),
      fc.subarray(['neck', 'shoulder', 'elbow', 'wrist', 'lower_back', 'hip', 'knee', 'ankle'] as const, { minLength: 1 }).map((areas) => ({ kind: 'sore' as const, areas: [...areas] })),
    ), (who, own, start, change) => {
      const s = freeze(engine.newSnapshot(who, own, start));
      const session = engine.upcoming(s, start, 1)[0]!;
      const r = engine.rebuild(s, session, change, start);
      const left = r.items.map((it) => it.prescription.exerciseId);
      expect(new Set(left).size).toBe(left.length);
      for (const it of session.items) if (!left.includes(it.prescription.exerciseId)) expect(r.changes.some((c) => c.exerciseId === it.prescription.exerciseId)).toBe(true);
      for (const c of r.changes) expect(c.text).not.toMatch(FORBIDDEN);
      if (r.advice) expect(r.advice).not.toMatch(FORBIDDEN);
      if (change.kind === 'time') expect(r.minutes).toBeLessThanOrEqual(change.minutes);
      if (change.kind === 'equipment') for (const it of r.items) check({ ...s, equipment: change.equipment }, it.prescription);
      if (change.kind === 'sore') for (const id of left) for (const a of change.areas) expect(exercise(id).loads).not.toContain(a);
    }), { numRuns: 250 });
  }, 30_000);

  test('upcoming days rise, never lie in the past, and moving a session is either done or explained', async () => {
    await fc.assert(fc.property(profile, START, fc.integer({ min: 0, max: 4 }), fc.integer({ min: -3, max: 20 }), fc.integer({ min: -400, max: 400 }), (who, start, index, days, clock) => {
      const own: Equipment = { dumbbells: [], barbell: null, bench: 'none', pullUpBar: true };
      let s = engine.newSnapshot(who, own, start);
      s = trainDay(s, engine.upcoming(s, start, 1)[0]!, lifter(5, 0).lift, start);
      const now = start + clock * DAY;
      const today = engine.dayOf(now);
      const day = engine.dayOf(now + days * DAY);
      const r = engine.moveSession(freeze(s), index, day, now);
      const list = engine.upcoming(r.snapshot, now, 6).map((q) => q.day);
      list.forEach((d, i) => { expect(d >= today).toBe(true); if (i) expect(d > list[i - 1]!).toBe(true); });
      if (r.snapshot !== s) expect(list[index]).toBe(day); else expect(r.warning).toBeTruthy();
      if (r.warning) expect(r.warning).not.toMatch(FORBIDDEN);
    }), { numRuns: 100 });
  }, 30_000);
});
