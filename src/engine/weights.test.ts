import { describe, expect, test } from 'vitest';
import type { ExerciseId } from '../contracts/types.ts';
import { engine } from './index.ts';
import { at, deltas, did, GYM, kg, lb, NOTHING, pairs, person, plates, total } from './testkit.ts';

const NEXT = '2026-03-10';
const go = (s: ReturnType<typeof person>, id: ExerciseId, day = NEXT) => engine.prescribe(s, id, at(day));
const only = (...values: number[]) => ({ ...NOTHING, bench: 'adjustable' as const, dumbbells: values.map((v) => ({ weight: kg(v), count: 2 as const })) });

describe('the mock-up session', () => {
  test('bench 50 kg with 12, 12, 12 and 4+ left becomes 55', () => {
    const p = go(did(person(), 'barbell-bench-press', '2026-03-05', [[kg(50), 12, 3], [kg(50), 12, 3], [kg(50), 12, 4]]), 'barbell-bench-press');
    expect(p.weight).toEqual(kg(55));
    expect(deltas(p)).toEqual([['ready', 2.5], ['easy', 2.5]]);
    expect(p.amount).toEqual({ from: 50, to: 55, unit: 'kg' });
    expect(p.reasons[0]!.title).toBe('You did 12, 12 and 12 reps');
    expect(p.headline).toBe('You earned the extra weight.');
    expect(p.last).toBe('2026-03-05');
  });
  test('Romanian deadlift 28 after 16 days becomes 24', () => {
    const p = go(did(person(), 'dumbbell-romanian-deadlift', '2026-03-05', [[kg(28), 10, 2], [kg(28), 10, 2], [kg(28), 9, 1]]), 'dumbbell-romanian-deadlift', '2026-03-21');
    expect(p.weight).toEqual(kg(24));
    expect(deltas(p)).toEqual([['time-away', -2.8], ['fits-equipment', -1.2]]);
    expect(p.reasons[0]!.title).toBe('16 days since you did this');
  });
  test('row with 11, 10 and 9 keeps its weight', () => {
    const p = go(did(person(), 'one-arm-row', '2026-03-05', [[kg(18), 11, 2], [kg(18), 10, 2], [kg(18), 9, 1]]), 'one-arm-row');
    expect(p.weight).toEqual(kg(18));
    expect(p.reasons.map((r) => r.code)).toContain('not-yet');
    expect(p.headline).toBe('Same weight. Try for one more rep.');
  });
  test('plank held 35 seconds three times becomes 40', () => {
    const p = go(did(person(), 'plank', '2026-03-05', [[null, 35, null], [null, 35, null], [null, 35, null]]), 'plank');
    expect(p.amount).toEqual({ from: 35, to: 40, unit: 's' });
    expect(deltas(p)).toEqual([['longer-hold', 5]]);
  });
});

describe('next weight table', () => {
  const bench = (sets: [number, 0 | 1 | 2 | 3 | 4][], w = 50, s = person()) =>
    go(did(s, 'barbell-bench-press', '2026-03-05', sets.map(([reps, left]) => [kg(w), reps, left])), 'barbell-bench-press');
  test('top of the range with 2 left on every set: one step', () => expect(bench([[12, 3], [12, 2], [12, 2]]).weight).toEqual(kg(52.5)));
  test('one set with only 1 left: no rise', () => expect(bench([[12, 3], [12, 2], [12, 1]]).weight).toEqual(kg(50)));
  test('the second step stays within 10 percent', () => {
    expect(bench([[12, 4], [12, 4], [12, 4]], 45).weight).toEqual(kg(47.5));
    expect(bench([[12, 4], [12, 4], [12, 4]], 50).weight).toEqual(kg(55));
  });
  test('one set under the range: same weight', () => expect(bench([[10, 1], [9, 0], [7, 0]]).weight).toEqual(kg(50)));
  test('two sets under the range: one step down', () => {
    const p = bench([[9, 0], [7, 0], [6, 0]]);
    expect(deltas(p)).toEqual([['too-heavy', -2.5]]);
    expect(p.weight).toEqual(kg(47.5));
  });
  test('moved down during the session: start where you finished', () => {
    const p = go(did(person(), 'barbell-bench-press', '2026-03-05', [[kg(50), 6, 0], [kg(47.5), 9, 1], [kg(47.5), 8, 0]]), 'barbell-bench-press');
    expect(p.amount).toEqual({ from: 50, to: 47.5, unit: 'kg' });
  });
  test('sets left undone: no rise', () => {
    const s = did(person(), 'barbell-bench-press', '2026-03-05', [[kg(50), 12, 4], [kg(50), 12, 4]], { sets: 3 });
    expect(go(s, 'barbell-bench-press').weight).toEqual(kg(50));
  });
  test.each([[13, 50], [14, 45], [27, 45], [28, 40], [90, 40]])('%i days away: from 50 to %d', (days, to) => {
    const s = did(person(), 'barbell-bench-press', '2026-03-05', [[kg(50), 10, 2], [kg(50), 10, 2], [kg(50), 9, 2]]);
    expect(engine.prescribe(s, 'barbell-bench-press', at('2026-03-05') + days * 864e5).weight).toEqual(kg(to));
  });
  test('no rise after time away, however good the last session was', () => {
    const s = did(person(), 'barbell-bench-press', '2026-03-05', [[kg(50), 12, 4], [kg(50), 12, 4], [kg(50), 12, 4]]);
    expect(go(s, 'barbell-bench-press', '2026-03-20').weight).toEqual(kg(45));
  });
  test('someone who comes every two weeks is lowered once, then trains normally', () => {
    let s = did(person(), 'barbell-bench-press', '2026-03-02', [[kg(50), 12, 2], [kg(50), 12, 2]]);
    s = did(s, 'barbell-bench-press', '2026-03-16', [[kg(45), 12, 2], [kg(45), 12, 2]]);
    expect(go(s, 'barbell-bench-press', '2026-03-30').weight).toEqual(kg(47.5));
  });
  test('an override is the new starting point', () => {
    let s = did(person(), 'barbell-bench-press', '2026-03-05', [[kg(40), 10, 2], [kg(40), 10, 2]]);
    const first = s.sessions[0]!;
    s = { ...s, sessions: [{ ...first, items: [{ ...first.items[0]!, prescription: { ...first.items[0]!.prescription, weight: kg(30) }, override: kg(40) }] }] };
    const p = go(s, 'barbell-bench-press');
    expect(p.amount).toEqual({ from: 40, to: 40, unit: 'kg' });
    expect(p.reasons[0]!.code).toBe('your-change');
  });
});

describe('required reps when the next weight is a big jump', () => {
  const at12 = (reps: number, ...own: number[]) =>
    go(did(person({}, only(...own)), 'goblet-squat', '2026-03-05', [[kg(own[0]!), reps, 2], [kg(own[0]!), reps, 2], [kg(own[0]!), reps, 2]]), 'goblet-squat');
  test('up to 10 percent: top of the range', () => expect(at12(12, 20, 22).weight).toEqual(kg(22)));
  test('up to 25 percent: top + 3', () => {
    expect(at12(14, 16, 20).weight).toEqual(kg(16));
    expect(at12(14, 16, 20).required).toBe(15);
    expect(at12(15, 16, 20).weight).toEqual(kg(20));
  });
  test('up to 50 percent: top + 6', () => {
    expect(at12(17, 10, 15).weight).toEqual(kg(10));
    expect(at12(18, 10, 15).weight).toEqual(kg(15));
  });
  test('more than 50 percent: never by itself, first reps, then a set, then a word about a weight in between', () => {
    const one = at12(18, 10, 20);
    expect(one.weight).toEqual(kg(10));
    expect(one.required).toBe(18);
    expect(one.reasons.map((r) => r.code)).toEqual(expect.arrayContaining(['more-sets', 'big-jump']));
    expect(one.reasons.some((r) => r.detail.includes('in between'))).toBe(true);
  });
  test('the lightest weight is too heavy: keep it and do two sets at the bottom of the range', () => {
    const p = go(did(person({}, only(20, 22)), 'goblet-squat', '2026-03-05', [[kg(20), 6, 0], [kg(20), 5, 0], [kg(20), 5, 0]]), 'goblet-squat');
    expect(p).toMatchObject({ weight: kg(20), sets: 2, target: { low: 8, high: 8 } });
  });
  test('at the heaviest weight, reps go up instead', () => {
    const p = go(did(person({}, only(20, 22)), 'goblet-squat', '2026-03-05', [[kg(22), 12, 3], [kg(22), 12, 3], [kg(22), 12, 3]]), 'goblet-squat');
    expect(p).toMatchObject({ weight: kg(22), required: 18 });
  });
  test('a weight that failed before asks for more reps, and stops rising by itself after three tries', () => {
    let s = person();
    const day = (n: number) => engine.dayOf(at('2026-03-02') + n * 4 * 864e5);
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) {
      const p = go(s, 'overhead-press', day(i));
      const w = p.finding ? kg(40) : p.weight!;
      seen.push(w.value);
      const reps = w.value > 40 ? 5 : 30;
      s = did(s, 'overhead-press', day(i), [[w, reps, 2], [w, reps, 2], [w, reps, 2]]);
    }
    expect(seen.filter((v) => v > 40).length).toBe(3);
    expect(new Set(seen.slice(-20))).toEqual(new Set([40]));
  });
});

describe('first weight', () => {
  test('starts at the lightest weight and looks for the right one', () => {
    const p = go(person(), 'goblet-squat');
    expect(p).toMatchObject({ finding: true, weight: kg(2), amount: { from: null, to: null } });
    expect(go(person(), 'back-squat').weight).toEqual(kg(20));
  });
  test('a weight typed in setup is used, rounded down to one you own', () => {
    const p = go(person({ known: { 'goblet-squat': kg(17) } }), 'goblet-squat');
    expect(p).toMatchObject({ finding: false, weight: kg(16), amount: { from: 17, to: 16 } });
    expect(total(p)).toBe(16);
  });
  test('the session after says where the weight came from', () => {
    const s = did(person(), 'goblet-squat', '2026-03-05', [[kg(18), 10, 2], [kg(18), 9, 2]], { finding: true });
    const p = go(s, 'goblet-squat');
    expect(p.reasons[0]).toMatchObject({ code: 'first-find', delta: 0 });
    expect(p.weight).toEqual(kg(18));
  });
});

describe('awkward equipment', () => {
  const ten = { ...NOTHING, dumbbells: [{ weight: kg(10), count: 1 as const }] };
  test('one 10 kg dumbbell', () => {
    expect(engine.weightsFor('goblet-squat', ten)).toEqual([kg(10)]);
    expect(engine.weightsFor('dumbbell-shoulder-press', ten)).toEqual([]);
    expect(engine.weightsFor('push-up', ten)).toEqual([]);
    const p = go(person({}, ten), 'goblet-squat');
    expect(p).toMatchObject({ weight: kg(10), finding: false });
    for (const t of person({}, ten).plan.templates) expect(t.exercises.length).toBeGreaterThan(3);
  });
  test('two single dumbbells of the same weight are a pair', () => {
    const eq = { ...NOTHING, dumbbells: [{ weight: kg(10), count: 1 as const }, { weight: kg(10), count: 1 as const }] };
    expect(engine.weightsFor('dumbbell-shoulder-press', eq)).toEqual([kg(10)]);
  });
  test('a bar without plates', () => {
    const eq = { ...NOTHING, barbell: { bar: kg(20), plates: [] } };
    expect(engine.weightsFor('deadlift', eq)).toEqual([kg(20)]);
    expect(engine.platesFor(kg(20), eq)).toEqual([]);
    expect(engine.platesFor(kg(25), eq)).toBeNull();
  });
  test('a bar and plates in lb with a profile in kg: numbers as printed on the plates', () => {
    const eq = { ...NOTHING, barbell: { bar: lb(45), plates: plates('lb', [2.5, 1], [5, 1], [10, 1], [25, 1], [45, 1]) } };
    let s = person({}, eq);
    expect(engine.weightsFor('deadlift', eq).slice(0, 3)).toEqual([lb(45), lb(50), lb(55)]);
    s = did(s, 'deadlift', '2026-03-05', [[lb(100), 12, 2], [lb(100), 12, 2], [lb(100), 12, 3]]);
    expect(go(s, 'deadlift')).toMatchObject({ weight: lb(105), amount: { from: 100, to: 105, unit: 'lb' } });
  });
  test('a 45 lb bar with kg plates', () => {
    const eq = { ...NOTHING, barbell: { bar: lb(45), plates: plates('kg', [2.5, 1], [10, 1], [20, 1]) } };
    const all = engine.weightsFor('deadlift', eq);
    expect(all[0]).toEqual(kg(20.41));
    for (const w of all) expect(engine.platesFor(w, eq)).not.toBeNull();
    const s = did(person({}, eq), 'deadlift', '2026-03-05', [[kg(60.41), 12, 2], [kg(60.41), 12, 2], [kg(60.41), 12, 2]]);
    expect(go(s, 'deadlift').weight).toEqual(kg(65.41));
  });
  test('dumbbells in both units keep their own numbers', () => {
    const eq = { ...NOTHING, dumbbells: [{ weight: lb(20), count: 2 as const }, { weight: kg(10), count: 2 as const }] };
    expect(engine.weightsFor('goblet-squat', eq)).toEqual([lb(20), kg(10)]);
    const p = go(did(person({}, eq), 'goblet-squat', '2026-03-05', [[lb(20), 15, 2], [lb(20), 15, 2]]), 'goblet-squat');
    expect(p.weight).toEqual(kg(10));
    expect(total(p)).toBe(10);
  });
  test('plates come heaviest first, also when the obvious first plate leads nowhere', () => {
    expect(engine.platesFor(kg(75), GYM)).toEqual([kg(20), kg(5), kg(2.5)]);
    const eq = { ...NOTHING, barbell: { bar: kg(20), plates: plates('kg', [15, 1], [10, 2]) } };
    expect(engine.platesFor(kg(60), eq)).toEqual([kg(10), kg(10)]);
  });
  test('tiny plates do not make tiny steps', () => {
    const eq = { ...NOTHING, barbell: { bar: kg(20), plates: plates('kg', [0.5, 2], [1.25, 1], [5, 1]) } };
    const s = did(person({}, eq), 'overhead-press', '2026-03-05', [[kg(20), 15, 2], [kg(20), 15, 2]]);
    expect(go(s, 'overhead-press').weight).toEqual(kg(22.5));
  });
  test('the weight is gone: round down to one that exists', () => {
    const s = did(person({}, only(10, 14, 20)), 'goblet-squat', '2026-03-05', [[kg(18), 9, 2], [kg(18), 9, 2]]);
    const p = go(s, 'goblet-squat');
    expect(p.weight).toEqual(kg(14));
    expect(deltas(p)).toEqual([['fits-equipment', -4]]);
  });
  test('a day with borrowed lighter dumbbells does not reset the weight', () => {
    let s = did(person(), 'goblet-squat', '2026-03-05', [[kg(20), 10, 2], [kg(20), 10, 2]]);
    const before = [{ prescription: engine.prescribe(s, 'goblet-squat', at('2026-03-08')), results: [] }];
    s = did(s, 'goblet-squat', '2026-03-08', [[kg(8), 12, 4], [kg(8), 12, 4]]);
    s.sessions[1]!.before = before;
    expect(go(s, 'goblet-squat').weight).toEqual(kg(20));
  });
  test('no equipment for the move at all', () => {
    const p = go(person({}, NOTHING), 'back-squat');
    expect(p.weight).toBeNull();
    expect(p.headline).toMatch(/barbell/);
  });
});

test('after a break, a big step back up to a weight that went well before is open again', () => {
  const own = { ...NOTHING, dumbbells: pairs(4, 24, 4) };
  let s = did(person({}, own), 'goblet-squat', '2026-03-02', [[kg(8), 12, 2], [kg(8), 12, 2]]);
  const away = engine.prescribe(s, 'goblet-squat', at('2026-03-25'));
  expect(away.weight).toEqual(kg(4));
  expect(away.required).toBe(18);
  s = did(s, 'goblet-squat', '2026-03-25', [[kg(4), 18, 4], [kg(4), 18, 4]]);
  const back = engine.prescribe(s, 'goblet-squat', at('2026-03-27'));
  expect(back.weight).toEqual(kg(8));
  expect(back.reasons.map((r) => r.code)).toContain('ready');
});
