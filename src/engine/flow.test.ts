import { describe, expect, test } from 'vitest';
import type { SessionItem, SetResult, Snapshot } from '../contracts/types.ts';
import { exercise, EXERCISES } from '../content/exercises.ts';
import { engine } from './index.ts';
import { at, did, GYM, kg, NOTHING, pairs, person, plates } from './testkit.ts';

const DAY = 864e5;
const known = Object.fromEntries(EXERCISES.map((e) => [e.id, kg(20)]));
const train = (s: Snapshot, now: number): Snapshot => {
  const next = engine.upcoming(s, now, 1)[0]!;
  const items = next.items.map((it): SessionItem => ({ ...it, results: Array.from({ length: it.prescription.sets }, (_, k) => (
    { weight: it.prescription.weight, done: it.prescription.target.low, left: exercise(it.prescription.exerciseId).measure === 'seconds' ? null : 2, at: now + k * 60000 })) }));
  return { ...s, sessions: [...s.sessions, { ...next, items, status: 'done', day: engine.dayOf(now), startedAt: now, finishedAt: now + 30 * 60000 }] };
};
const item = (over: Partial<SessionItem['prescription']>, results: SetResult[] = []): SessionItem =>
  ({ prescription: { ...engine.prescribe(person(), 'goblet-squat', at('2026-03-02')), ...over }, results });

describe('goals', () => {
  test.each([
    ['strength', 'back-squat', 4, 6, 180], ['strength', 'goblet-squat', 6, 8, 120], ['strength', 'lateral-raise', 6, 8, 60],
    ['muscle', 'back-squat', 8, 12, 150], ['muscle', 'goblet-squat', 8, 12, 90], ['muscle', 'lateral-raise', 8, 12, 60],
    ['fitness', 'back-squat', 8, 12, 120], ['fitness', 'goblet-squat', 8, 12, 75], ['fitness', 'crunch', 8, 12, 45],
  ] as const)('%s %s', (goal, id, low, high, rest) =>
    expect(engine.prescribe(person({ goal }), id, at('2026-03-02'))).toMatchObject({ target: { low, high }, restSeconds: rest }));
  test('holds', () => expect(engine.prescribe(person(), 'plank', at('2026-03-02')).target).toEqual({ low: 20, high: 45 }));
});

describe('first weight, set by set', () => {
  const find = item({ finding: true, weight: kg(10), sets: 2 });
  const tried = (value: number, left: 0 | 1 | 2 | 3 | 4, done = 8): SetResult => ({ weight: kg(value), done, left, finding: true, at: 0 });
  test('up one dumbbell while 4 or more are left', () => {
    expect(engine.nextSet(find, GYM)).toMatchObject({ kind: 'find', weight: kg(10), tryNumber: 1 });
    expect(engine.nextSet({ ...find, results: [tried(10, 4)] }, GYM)).toMatchObject({ kind: 'find', weight: kg(12), tryNumber: 2 });
    expect(engine.nextSet({ ...find, results: [tried(10, 4), tried(12, 3)] }, GYM)).toMatchObject({ kind: 'found', weight: kg(12) });
  });
  test('five tries at most', () => expect(engine.nextSet({ ...find, results: [10, 12, 14, 16, 18].map((v) => tried(v, 4)) }, GYM)).toMatchObject({ kind: 'found', weight: kg(18) }));
  test('fewer than 8 reps: the weight below', () => expect(engine.nextSet({ ...find, results: [tried(10, 4), tried(12, 0, 5)] }, GYM)).toMatchObject({ kind: 'found', weight: kg(10) }));
  test.each([['barbell-bench-press', 25], ['back-squat', 30], ['deadlift', 30]] as const)('%s goes to %d', (exerciseId, value) =>
    expect(engine.nextSet(item({ exerciseId, finding: true, weight: kg(20) }, [tried(20, 4)]), GYM)).toMatchObject({ kind: 'find', weight: kg(value) }));
  test('working sets follow, then it is finished', () => {
    const work = (done: number, value = 12): SetResult => ({ weight: kg(value), done, left: 2, at: 1 });
    const base = [tried(10, 4), tried(12, 3)];
    expect(engine.nextSet({ ...find, results: [...base, work(10)] }, GYM)).toMatchObject({ kind: 'work', weight: kg(12), setNumber: 2, text: null });
    expect(engine.nextSet({ ...find, results: [...base, work(10), work(9)] }, GYM)).toEqual({ kind: 'finished' });
  });
  test('tries at the limit go on in the next session', () => {
    const s = did(person(), 'goblet-squat', '2026-03-03', [[kg(10), 12, 4], [kg(10), 12, 4]], { finding: true, weight: kg(2) });
    s.sessions[0]!.items[0]!.results.unshift(...[2, 4, 6, 8, 10].map((v) => tried(v, 4)));
    expect(engine.prescribe(s, 'goblet-squat', at('2026-03-06'))).toMatchObject({ finding: true, weight: kg(12) });
  });
});

describe('during the session', () => {
  const set = (value: number, done: number): SetResult => ({ weight: kg(value), done, left: 1, at: 1 });
  const base = item({ finding: false, weight: kg(20), sets: 3 });
  test('a set under the range suggests one step less', () => {
    expect(engine.nextSet({ ...base, results: [set(20, 6)] }, GYM)).toMatchObject({ kind: 'work', weight: kg(18), setNumber: 2, text: expect.stringContaining('18 kg') });
    expect(engine.nextSet({ ...base, results: [set(20, 6), set(18, 9)] }, GYM)).toMatchObject({ weight: kg(18), text: null });
  });
  test('an override wins, also when typed after the first set', () => {
    expect(engine.nextSet({ ...base, override: kg(24) }, GYM)).toMatchObject({ weight: kg(24) });
    expect(engine.nextSet({ ...base, override: kg(24), results: [set(20, 10)] }, GYM)).toMatchObject({ weight: kg(24), setNumber: 2 });
  });
  test('skipped is finished', () => expect(engine.nextSet({ ...base, skipped: true }, GYM)).toEqual({ kind: 'finished' }));
});

describe('time', () => {
  test('two sets of ten with 90 seconds rest take five minutes', () => expect(engine.minutesOf([item({ finding: false, sets: 2, restSeconds: 90 })])).toBe(5));
});

describe('the week', () => {
  const combos = (['strength', 'muscle', 'fitness'] as const).flatMap((goal) => ([2, 3, 4] as const).flatMap((daysPerWeek) =>
    ([20, 30, 45, 60] as const).flatMap((minutes) => (['new', 'some', 'regular'] as const).flatMap((experience) =>
      [NOTHING, GYM, { ...NOTHING, dumbbells: pairs(5, 20, 5) }].map((eq) => ({ goal, daysPerWeek, minutes, experience, eq }))))));
  test('every plan fits its time, uses only owned equipment, and trains push, pull, squat and hinge', () => {
    for (const { eq, ...c } of combos) {
      const s = person({ ...c, known }, eq);
      expect(s.plan.templates).toHaveLength(c.daysPerWeek);
      const slots = new Set<string>();
      const sessions = engine.upcoming(s, at('2026-03-02'), c.daysPerWeek);
      for (const [t, template] of s.plan.templates.entries()) {
        expect(new Set(template.exercises.map((e) => e.id)).size).toBe(template.exercises.length);
        for (const e of template.exercises) {
          slots.add(exercise(e.id).slot);
          expect(e.sets).toBeGreaterThanOrEqual(2);
          expect(e.sets).toBeLessThanOrEqual(4);
          if (exercise(e.id).load !== 'none' && exercise(e.id).load !== 'bar') expect(engine.weightsFor(e.id, eq).length).toBeGreaterThan(0);
        }
        expect(engine.minutesOf(sessions[t]!.items)).toBeLessThanOrEqual(c.minutes);
      }
      const lengths = s.plan.templates.map((x) => engine.minutesOf(sessions[s.plan.templates.indexOf(x)]!.items));
      if (c.experience !== 'new') expect(Math.min(...lengths) * 3, JSON.stringify({ c, lengths })).toBeGreaterThan(Math.max(...lengths));
      for (const slot of ['squat', 'hinge', 'push', 'pull']) expect(slots, JSON.stringify({ c, slot })).toContain(slot);
      for (const t of Object.values(s.plan.targets)) if (t.planned < t.wanted) expect(s.plan.notes.length, JSON.stringify(c)).toBeGreaterThan(0);
    }
  }, 30_000);
  test('four days split into upper and lower', () => expect(person({ daysPerWeek: 4 }).plan.templates.map((t) => t.name)).toEqual(['Upper body A', 'Lower body A', 'Upper body B', 'Lower body B']));
  test('a beginner starts lighter and builds up to the full plan', () => {
    let s = person({ experience: 'new', minutes: 60, known });
    const sets = (x: Snapshot, now: number) => engine.upcoming(x, now, 3).reduce((n, q) => n + q.items.reduce((m, i) => m + i.prescription.sets, 0), 0);
    const full = s.plan.templates.reduce((n, t) => n + t.exercises.reduce((m, e) => m + e.sets, 0), 0);
    expect(sets(s, at('2026-03-02'))).toBeLessThan(full * 0.85);
    let now = at('2026-03-02');
    for (let i = 0; i < 18; i++, now += 2 * DAY) s = train(s, now);
    expect(sets(s, now)).toBeGreaterThanOrEqual(full);
  });
  test('without anything to pull on, it says so', () => expect(person({}, NOTHING).plan.notes.join(' ')).toMatch(/pull-up bar/));
});

describe('the queue', () => {
  const now = at('2026-03-02');
  const gaps = (days: string[]) => days.slice(1).map((d, i) => Math.round((at(d) - at(days[i]!)) / DAY));
  test.each([[2, [3, 4, 3, 4]], [3, [2, 2, 3, 2, 2, 3]], [4, [1, 2, 1, 3, 1, 2]]] as const)('%i days a week', (daysPerWeek, want) => {
    const list = engine.upcoming(person({ daysPerWeek }), now, want.length + 1);
    expect(list[0]!.day).toBe('2026-03-02');
    expect(gaps(list.map((q) => q.day))).toEqual(want);
  });
  test('a missed session stays next in line and later ones shift', () => {
    const s = train(person(), now);
    expect(engine.upcoming(s, now + 2 * DAY, 1)[0]).toMatchObject({ template: 1, day: '2026-03-04' });
    const late = engine.upcoming(s, now + 5 * DAY, 2);
    expect(late.map((q) => [q.template, q.day])).toEqual([[1, '2026-03-07'], [2, '2026-03-09']]);
  });
  test('rest day: nothing due', () => {
    const s = train(person(), now);
    expect(engine.dueToday(s, now)).toBeNull();
    expect(engine.dueToday(s, now + DAY)).toBeNull();
    expect(engine.dueToday(s, now + 2 * DAY)).toMatchObject({ template: 1 });
  });
  test('after a long pause it starts again today', () => expect(engine.upcoming(train(person(), now), now + 30 * DAY, 1)[0]!.day).toBe('2026-04-01'));
  test('moving a session warns about back-to-back days but allows it', () => {
    const s = train(person(), now);
    const r = engine.moveSession(s, 0, '2026-03-03', now);
    expect(r.warning).toMatch(/back-to-back/);
    expect(engine.upcoming(r.snapshot, now, 2).map((q) => q.day)).toEqual(['2026-03-03', '2026-03-05']);
    expect(engine.moveSession(s, 0, '2026-03-06', now).warning).toBeNull();
    expect(s.moved).toEqual({});
  });
  test('a session cannot move into the past or before the one that comes first', () => {
    const s = person();
    for (const [i, d] of [[0, '2026-03-01'], [1, '2026-03-02'], [0, 'soon'], [9999, '2026-03-09'], [-1, '2026-03-09']] as const) {
      const r = engine.moveSession(s, i, d, now);
      expect(r.snapshot).toEqual(s);
      expect(r.warning).toBeTruthy();
    }
  });
});

describe('clock and calendar', () => {
  test('midnight', () => {
    expect(engine.dayOf(new Date(2026, 2, 2, 23, 59, 59).getTime())).toBe('2026-03-02');
    expect(engine.dayOf(new Date(2026, 2, 3, 0, 0, 0).getTime())).toBe('2026-03-03');
  });
  test('whole days at any hour, also over clock changes', () => {
    const s = did(person(), 'barbell-bench-press', '2026-03-20', [[kg(50), 10, 2], [kg(50), 10, 2]]);
    for (const hour of [0, 1, 2, 3, 23]) {
      expect(engine.prescribe(s, 'barbell-bench-press', at('2026-04-02', hour)).weight).toEqual(kg(50));
      expect(engine.prescribe(s, 'barbell-bench-press', at('2026-04-03', hour)).weight).toEqual(kg(45));
    }
    for (let h = 0; h < 366 * 24; h++) if (!/^202[67]-\d\d-\d\d$/.test(engine.dayOf(at('2026-01-01', 0) + h * 36e5))) throw new Error(String(h));
  });
  test('a clock set back: no time away, and a session is due today, not next year', () => {
    const s = train(person(), at('2026-03-20'));
    const back = at('2025-06-01');
    expect(engine.upcoming(s, back, 1)[0]!.day).toBe('2025-06-01');
    for (const it of engine.upcoming(s, back, 1)[0]!.items) expect(it.prescription.reasons.map((r) => r.code)).not.toContain('time-away');
    expect(() => [engine.weeks(s, back, 4), engine.muscles(s, back), engine.summary(s, s.sessions[0]!, back)]).not.toThrow();
  });
  test('a flight west: the last session is dated tomorrow', () => {
    const s = train(person(), at('2026-03-20'));
    expect(engine.upcoming(s, at('2026-03-19'), 1)[0]!.day).toBe('2026-03-22');
  });
});

describe('what changed today', () => {
  const now = at('2026-03-02');
  const strong = person({ minutes: 60, known });
  const session = engine.upcoming(strong, now, 1)[0]!;
  test.each([10, 20, 30, 45] as const)('%i minutes', (minutes) => {
    const r = engine.rebuild(strong, session, { kind: 'time', minutes }, now);
    expect(r.minutes).toBeLessThanOrEqual(minutes);
    expect(r.items.length).toBeGreaterThan(0);
    for (const it of r.items) expect(it.prescription.sets).toBeGreaterThanOrEqual(2);
    for (const it of session.items) if (!r.items.some((x) => x.prescription.exerciseId === it.prescription.exerciseId))
      expect(r.changes.some((c) => c.exerciseId === it.prescription.exerciseId && (c.what === 'moved' || c.what === 'dropped'))).toBe(true);
    expect(r.carry.map((c) => c.id)).toEqual(r.changes.filter((c) => c.what === 'moved').map((c) => c.exerciseId));
    const next = engine.upcoming({ ...strong, carry: r.carry, sessions: [{ ...session, items: r.items, status: 'done' }] }, now, 1)[0]!;
    expect(next.carried ?? []).toEqual(r.carry.map((c) => c.id));
    expect(engine.minutesOf(next.items)).toBeLessThanOrEqual(70);
  });
  test('small moves go first, then core, then sets', () => {
    const early = ['small', 'core'];
    for (const minutes of [45, 30, 20, 10] as const) {
      const r = engine.rebuild(strong, session, { kind: 'time', minutes }, now);
      const left = r.items.map((i) => exercise(i.prescription.exerciseId).slot);
      const gone = r.changes.filter((c) => c.what === 'dropped' || c.what === 'moved').map((c) => exercise(c.exerciseId).slot);
      if (gone.some((g) => !early.includes(g)) || r.changes.some((c) => c.what === 'fewer-sets')) expect(left.some((l) => early.includes(l))).toBe(false);
      if (gone.some((g) => !early.includes(g))) for (const it of r.items) expect(it.prescription.sets).toBe(2);
    }
  });
  test('the main move trained most recently goes first', () => {
    const s = did(strong, 'dumbbell-bench-press', '2026-03-01', [[kg(20), 10, 2], [kg(20), 10, 2]]);
    const r = engine.rebuild(s, session, { kind: 'time', minutes: 20 }, now);
    expect(r.items.map((i) => exercise(i.prescription.exerciseId).slot)).not.toContain('push');
  });
  test('enough time: nothing changes', () => {
    const s = person({ minutes: 20, known });
    expect(engine.rebuild(s, engine.upcoming(s, now, 1)[0]!, { kind: 'time', minutes: 45 }, now).changes).toEqual([]);
  });
  test('no equipment today: same kind of move instead', () => {
    const r = engine.rebuild(strong, session, { kind: 'equipment', equipment: NOTHING }, now);
    for (const it of r.items) expect(exercise(it.prescription.exerciseId).load).toBe('none');
    for (const c of r.changes) if (c.what === 'swapped') expect(exercise(c.to!).slot).toBe(exercise(c.exerciseId).slot);
    expect(new Set(r.items.map((i) => i.prescription.exerciseId)).size).toBe(r.items.length);
  });
  test('sore shoulder: nothing that loads it, and advice about pain', () => {
    const r = engine.rebuild(strong, session, { kind: 'sore', areas: ['shoulder'] }, now);
    for (const it of r.items) expect(exercise(it.prescription.exerciseId).loads).not.toContain('shoulder');
    expect(r.advice).toMatch(/professional/);
    expect(r.carry).toEqual([]);
  });
  test('work already done today is never taken out', () => {
    const started = structuredClone(session);
    started.items.at(-1)!.results.push({ weight: null, done: 20, left: null, at: now });
    const r = engine.rebuild(strong, started, { kind: 'time', minutes: 10 }, now);
    expect(r.items.some((i) => i.results.length === 1)).toBe(true);
  });
});

describe('looking back', () => {
  const now = at('2026-03-02');
  test('summary', () => {
    const s = did(person(), 'dumbbell-bench-press', '2026-03-02', [[kg(20), 12, 2], [kg(20), 12, 2], [kg(20), 12, 2]]);
    const r = engine.summary({ ...s, sessions: [] }, s.sessions[0]!, now);
    expect(r).toMatchObject({ sets: 3, lifted: 1440 });
    expect(r.next[0]!.prescription.weight).toEqual(kg(22));
  });
  test('muscles fade by half every 48 hours', () => {
    const s = did(person(), 'barbell-bench-press', '2026-03-02', [[kg(20), 12, 2], [kg(20), 12, 2], [kg(20), 12, 2], [kg(20), 12, 2]]);
    const t = s.sessions[0]!.items[0]!.results.at(-1)!.at;
    const [a, b] = [engine.muscles(s, t), engine.muscles(s, t + 2 * DAY)];
    expect(a.chest.value).toBeCloseTo(4, 1);
    expect(a.triceps.value).toBeCloseTo(2, 1);
    expect(b.chest.value).toBeCloseTo(a.chest.value / 2, 2);
    expect([a.chest.word, b.chest.word, a.calves.word]).toEqual(['trained hard', 'trained lightly', 'rested']);
    expect(engine.muscles(s, t - DAY).chest.value).toBe(0);
    expect(a.chest.lastSets).toEqual([{ exerciseId: 'barbell-bench-press', day: '2026-03-02', sets: 4 }]);
  });
  test('weeks: past, current, three ahead; band from the plan, then from the last four weeks', () => {
    let s = person();
    let t = now;
    const first = engine.weeks(s, now, 2);
    expect(first.map((w) => w.kind)).toEqual(['past', 'past', 'current', 'ahead', 'ahead', 'ahead']);
    expect(first[2]!.start).toBe('2026-03-02');
    expect(first[3]!.sets).toBeGreaterThan(0);
    for (let i = 0; i < 15; i++) { s = train(s, t); t += [2, 2, 3][i % 3]! * DAY; }
    const all = engine.weeks(s, t, 5);
    const sum = all.slice(1, 5).reduce((n, w) => n + w.sets, 0);
    expect(all[5]!.band).toEqual({ low: Math.floor(sum / 5), high: Math.ceil(sum * 3 / 10) });
    expect(engine.weeks(s, t + 21 * DAY, 3).find((w) => w.kind === 'current')!.band.low).toBeGreaterThan(0);
  });
  test('history lists finished sessions', () => {
    const s = did(person(), 'goblet-squat', '2026-03-02', [[kg(20), 6, 0], [kg(18), 9, 1]]);
    expect(engine.history(s, 'goblet-squat')).toMatchObject([{ day: '2026-03-02', weight: kg(20) }]);
    expect(engine.history(s, 'deadlift')).toEqual([]);
  });
  test('plates helper covers every weight on offer', () => {
    const eq = { ...NOTHING, barbell: { bar: kg(15), plates: plates('kg', [1.25, 2], [2.5, 2], [7.5, 1], [10, 3]) } };
    for (const w of engine.weightsFor('deadlift', eq)) expect(engine.platesFor(w, eq)!.reduce((n, p) => n + 2 * p.value, 15)).toBeCloseTo(w.value, 6);
  });
});

describe('the example person', () => {
  test.each(['2026-12-26', '2026-04-02', '2028-03-01', '2026-10-27'])('on %s: eight weeks, believable, with a session today', (day) => {
    const now = at(day);
    const s = engine.example(now);
    const days = s.sessions.map((q) => q.day);
    expect([...days].sort()).toEqual(days);
    expect(days.at(-1)! < day).toBe(true);
    expect(Math.round((now - at(days[0]!)) / DAY)).toBeGreaterThanOrEqual(56);
    expect(s.sessions.length).toBeGreaterThan(16);
    expect(engine.dueToday(s, now)).not.toBeNull();
    const gaps = days.slice(1).map((d, i) => Math.round((at(d) - at(days[i]!)) / DAY));
    expect(Math.max(...gaps)).toBeGreaterThan(9);
    expect(s.sessions.filter((q) => q.before)).toHaveLength(1);
    expect(s.sessions.filter((q) => q.items.some((it) => it.override))).toHaveLength(1);
    const codes = new Set(s.sessions.flatMap((q) => q.items.flatMap((it) => it.prescription.reasons.map((r) => r.code))));
    for (const code of ['ready', 'easy', 'not-yet', 'time-away', 'your-change', 'fits-equipment', 'first-find', 'known', 'longer-hold', 'more-reps'] as const) expect([...codes]).toContain(code);
    const today = engine.dueToday(s, now)!.items.map((it) => it.prescription.reasons.map((r) => r.code));
    expect(today.filter((c) => c.includes('ready')).length).toBeGreaterThan(0);
    expect(engine.example(now)).toEqual(s);
  });
});
