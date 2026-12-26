import { describe, expect, test } from 'vitest';
import type { ExerciseId, Snapshot } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { engine } from './index.ts';
import { at, did, type Did, NOTHING, person } from './testkit.ts';

const BAR = { ...NOTHING, pullUpBar: true };
const reps = (...n: number[]): Did[] => n.map((r) => [null, r, 2]);
const day = (i: number) => engine.dayOf(at('2026-03-02') + i * 3 * 864e5);
const play = (s: Snapshot, id: ExerciseId, ...rows: number[][]) => rows.reduce((acc, r, i) => did(acc, id, day(s.sessions.length + i), reps(...r)), s);
const next = (s: Snapshot, id: ExerciseId) => engine.prescribe(s, id, at(day(s.sessions.length)));

describe('bodyweight progress', () => {
  test('first time: bottom of the range', () => expect(next(person({}, NOTHING), 'push-up').amount).toEqual({ from: null, to: 8, unit: 'reps' }));
  test('reps first', () => {
    const p = next(play(person({}, NOTHING), 'push-up', [9, 9, 8]), 'push-up');
    expect(p.amount).toEqual({ from: 8, to: 9, unit: 'reps' });
    expect(p.reasons[0]!.code).toBe('more-reps');
  });
  test('then sets, then the harder version', () => {
    let s = person({ minutes: 60 }, BAR);
    const start = next(s, 'chin-up').sets;
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const p = next(s, 'chin-up');
      seen.push(`${p.exerciseId} ${p.sets}`);
      if (p.exerciseId !== 'chin-up') break;
      s = did(s, 'chin-up', day(i), reps(...Array<number>(p.sets).fill(12)));
    }
    expect(seen.at(-1)).toMatch(/^pull-up/);
    expect(seen.length).toBe(4 - start + 2);
    expect(next(s, 'chin-up').reasons[0]!.code).toBe('harder-version');
  });
  test('under the range twice: the easier version', () => {
    const one = play(person({}, BAR), 'chin-up', [5, 4, 3]);
    expect(next(one, 'chin-up').exerciseId).toBe('chin-up');
    const p = next(play(one, 'chin-up', [5, 4, 4]), 'chin-up');
    expect(p.exerciseId).toBe('slow-lowering-chin-up');
    expect(p.reasons[0]!.code).toBe('easier-version');
  });
  test('no easier version: aim one rep above what was possible', () => {
    const p = next(play(person({ experience: 'new' }, NOTHING), 'hands-raised-push-up', [4, 3], [4, 3]), 'hands-raised-push-up');
    expect(p).toMatchObject({ exerciseId: 'hands-raised-push-up', sets: 2, amount: { from: 3, to: 4 }, target: { low: 4 } });
  });
  test('time away takes reps off and nothing goes up', () => {
    const s = play(person({}, NOTHING), 'push-up', [12, 12, 12]);
    expect(engine.prescribe(s, 'push-up', at(day(0)) + 15 * 864e5).amount).toEqual({ from: 12, to: 10, unit: 'reps' });
    expect(engine.prescribe(s, 'push-up', at(day(0)) + 30 * 864e5).amount).toEqual({ from: 12, to: 9, unit: 'reps' });
  });
  test('holds stop at 45 seconds', () => {
    let s = person({}, NOTHING);
    for (let i = 0; i < 12; i++) {
      const p = next(s, 'plank');
      expect(p.amount.to).toBeLessThanOrEqual(45);
      s = did(s, 'plank', day(i), Array.from({ length: p.sets }, () => [null, p.amount.to!, null] as Did));
    }
    expect(next(s, 'plank').amount.to).toBe(45);
  });
  test('chest work never disappears when pike push-ups arrive', () => {
    let s = person({ experience: 'new', daysPerWeek: 2 }, NOTHING);
    let now = at('2026-03-02');
    const last: string[] = [];
    for (let i = 0; i < 40; i++, now += 4 * 864e5) {
      const session = engine.upcoming(s, now, 1)[0]!;
      const items = session.items.map((it) => ({ ...it, results: Array.from({ length: it.prescription.sets }, (_, k) => ({ weight: null, done: it.prescription.exerciseId === 'plank' ? 45 : 15, left: 2 as const, at: now + k })) }));
      s = { ...s, sessions: [...s.sessions, { ...session, items, status: 'done', day: engine.dayOf(now) }] };
      if (i > 35) last.push(...items.map((it) => it.prescription.exerciseId));
    }
    expect(last).toContain('pike-push-up');
    expect(last).toContain('push-up');
  });
});

test('a harder version is earned once: every place of the plan with that move goes along', () => {
  let s = person({ experience: 'new', minutes: 45 }, NOTHING);
  const seen: string[] = [];
  let now = at('2026-03-02');
  for (let d = 0; d < 40; d++, now += 864e5) {
    const q = engine.dueToday(s, now);
    if (!q) continue;
    const items = q.items.map((it) => {
      const { exerciseId, sets, required } = it.prescription;
      if (exerciseId === 'push-up' || exerciseId === 'hands-raised-push-up') {
        if (it.prescription.reasons.some((r) => r.code === 'harder-version')) seen.push(`${q.day} ${exerciseId}`);
      }
      const done = exerciseId === 'push-up' ? 9 : required;
      return { ...it, results: Array.from({ length: sets }, (_, i) => ({ weight: null, done, left: exercise(exerciseId).measure === 'seconds' ? null : 1 as const, at: now + i })) };
    });
    s = engine.finish({ ...s, sessions: [...s.sessions, { ...q, status: 'active', startedAt: now, items }] }, q.id, now + 1000);
  }
  expect(seen).toHaveLength(1);
  expect(s.sessions.at(-1)!.items.map((it) => it.prescription.exerciseId)).not.toContain('hands-raised-push-up');
});
