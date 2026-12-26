// The life of a session: changed before it starts, started, finished, or never started at all.
import { describe, expect, test } from 'vitest';
import type { ExerciseId, Session, Snapshot } from '../contracts/types.ts';
import { exercise, EXERCISES } from '../content/exercises.ts';
import { engine } from './index.ts';
import { at, kg, person } from './testkit.ts';

const DAY = 864e5;
const now = at('2026-03-02');
const fresh = () => person({ minutes: 45, known: Object.fromEntries(EXERCISES.map((e) => [e.id, kg(20)])) });
const ids = (q: Session): ExerciseId[] => q.items.map((i) => i.prescription.exerciseId);
/** What the interface does when a change is accepted. */
const accept = (s: Snapshot, minutes: 10 | 20 | 30 | 45, t: number): Snapshot => {
  const session = engine.upcoming(s, t, 1)[0]!;
  const r = engine.rebuild(s, session, { kind: 'time', minutes }, t);
  const changed: Session = { ...session, items: r.items, before: session.before ?? session.items, carryBefore: session.carryBefore ?? s.carry };
  return { ...s, carry: r.carry, sessions: [...s.sessions.filter((q) => q.id !== session.id), changed] };
};
const start = (s: Snapshot, t: number): Snapshot => {
  const session: Session = { ...engine.upcoming(s, t, 1)[0]!, status: 'active', startedAt: t };
  return { ...s, sessions: [...s.sessions.filter((q) => q.id !== session.id), session] };
};
const work = (s: Snapshot, t: number): Snapshot => ({ ...s, sessions: s.sessions.map((q) => q.status !== 'active' ? q : { ...q, items: q.items.map((it) => ({
  ...it, results: Array.from({ length: it.prescription.sets }, (_, k) => ({ weight: it.prescription.weight, done: it.prescription.target.low, left: exercise(it.prescription.exerciseId).measure === 'seconds' ? null : 2 as const, at: t + k })) })) }) });
const active = (s: Snapshot) => s.sessions.find((q) => q.status === 'active')!;
const end = (s: Snapshot, t: number) => engine.finish(s, active(s).id, t);
/** Each exercise that was in the old session is either still there, waiting in `carry`, or was reported as dropped. */
const plain = (s: Snapshot, t: number, n: number) => engine.upcoming({ ...s, carry: [], sessions: s.sessions.filter((q) => q.status === 'done') }, t, n);

describe('accept, start, finish, next session', () => {
  test('the moved work arrives once, in the session after the changed one', () => {
    const s0 = fresh();
    const s1 = accept(s0, 20, now);
    expect(s1.carry.length).toBeGreaterThan(0);
    const moved = s1.carry.map((c) => c.id);
    const twice = (s: Snapshot, t: number, first: number) => {
      const list = engine.upcoming(s, t, 4);
      list.forEach((q, i) => expect(q.carried ?? [], `session ${i}`).toEqual(i === first ? moved : []));
      for (const q of list) expect(new Set(ids(q)).size).toBe(q.items.length);
    };
    expect(engine.dueToday(s1, now)!.items).toEqual(s1.sessions[0]!.items);
    twice(s1, now, 1);
    const s2 = work(start(s1, now), now);
    expect(engine.dueToday(s2, now)).toBeNull();
    twice(s2, now, 0);
    const s3 = end(s2, now + 36e5);
    expect(s3.sessions[0]).toMatchObject({ status: 'done', finishedAt: now + 36e5 });
    expect(s3.carry).toEqual(s1.carry);
    twice(s3, now + 2 * DAY, 0);
    const s4 = work(start(s3, now + 2 * DAY), now + 2 * DAY);
    expect(active(s4).carried).toEqual(moved);
    for (const q of engine.upcoming(s4, now + 2 * DAY, 3)) expect(q.carried).toBeUndefined();
    const s5 = end(s4, now + 2 * DAY);
    expect(s5.carry).toEqual([]);
    for (const q of engine.upcoming(s5, now + 4 * DAY, 3)) expect(q.carried).toBeUndefined();
  });
  test('the session that receives moved work is shortened too', () => {
    const s3 = end(work(start(accept(fresh(), 20, now), now), now), now);
    const day2 = now + 2 * DAY;
    const full = engine.upcoming(s3, day2, 1)[0]!;
    const s4 = accept(s3, 10, day2);
    const kept = ids(engine.upcoming(s4, day2, 1)[0]!);
    const waiting = s4.carry.map((c) => c.id);
    expect(waiting.filter((id) => kept.includes(id))).toEqual([]);
    for (const id of [...kept, ...waiting]) expect(ids(full)).toContain(id);
    const s5 = end(work(start(s4, day2), day2), day2);
    expect(s5.carry).toEqual(s4.carry);
    expect(engine.upcoming(s5, day2 + 2 * DAY, 1)[0]!.carried ?? []).toEqual(waiting);
  });
  test('changing the same session twice keeps what was already moved', () => {
    const once = accept(fresh(), 30, now);
    const again = accept(once, 10, now);
    for (const c of once.carry) expect(again.carry).toContainEqual(c);
    expect(again.sessions).toHaveLength(1);
    expect(new Set(again.carry.map((c) => c.id)).size).toBe(again.carry.length);
  });
});

describe('accept, then the day passes', () => {
  test('the full session is back and nothing is added twice', () => {
    const s0 = fresh();
    const s1 = accept(s0, 20, now);
    const later = now + DAY;
    expect(ids(engine.upcoming(s1, later, 1)[0]!)).toEqual(ids(engine.upcoming(s0, later, 1)[0]!));
    const s2 = engine.tidy(s1, later);
    expect(s2).toEqual(s0);
    expect(engine.upcoming(s2, later, 4)).toEqual(engine.upcoming(s0, later, 4));
    expect(engine.upcoming(s1, later, 4)).toEqual(engine.upcoming(s0, later, 4));
  });
  test('work that was waiting before the change waits again', () => {
    const s3 = end(work(start(accept(fresh(), 20, now), now), now), now);
    const day2 = now + 2 * DAY;
    const back = engine.tidy(accept(s3, 10, day2), day2 + DAY);
    expect(back).toEqual(s3);
    expect(engine.upcoming(back, day2 + DAY, 1)[0]!.carried).toEqual(s3.carry.map((c) => c.id));
  });
  test('tidy leaves everything else alone', () => {
    const s1 = accept(fresh(), 20, now);
    expect(engine.tidy(s1, now)).toEqual(s1);
    const s2 = start(s1, now);
    expect(engine.tidy(s2, now + 3 * DAY)).toEqual(s2);
  });
});

describe('finish', () => {
  test('moved days shift down by one, also when a day was picked during the workout', () => {
    let s: Snapshot = fresh();
    s = engine.moveSession(s, 1, '2026-03-05', now).snapshot;
    s = engine.moveSession(s, 2, '2026-03-08', now).snapshot;
    const days = engine.upcoming(s, now, 4).map((q) => q.day);
    expect(days.slice(0, 3)).toEqual(['2026-03-02', '2026-03-05', '2026-03-08']);
    s = work(start(s, now), now);
    expect(engine.upcoming(s, now, 3).map((q) => q.day)).toEqual(days.slice(1));
    s = engine.moveSession(s, 0, '2026-03-06', now).snapshot;
    expect(engine.upcoming(s, now, 2).map((q) => q.day)).toEqual(['2026-03-06', '2026-03-08']);
    s = end(s, now);
    expect(s.moved).toEqual({ 0: '2026-03-06', 1: '2026-03-08' });
    expect(engine.upcoming(s, now, 2).map((q) => q.day)).toEqual(['2026-03-06', '2026-03-08']);
  });
  test('a second tap or an unknown session changes nothing', () => {
    const s = end(work(start(fresh(), now), now), now);
    expect(engine.finish(s, s.sessions[0]!.id, now + 5)).toEqual(s);
    expect(engine.finish(s, 'nope', now)).toEqual(s);
  });
  test('a changed session can be dragged to another day and keeps its changes', () => {
    const s = accept(fresh(), 20, now);
    const r = engine.moveSession(s, 0, '2026-03-04', now);
    expect(engine.dueToday(r.snapshot, now)).toBeNull();
    expect(engine.dueToday(r.snapshot, now + 2 * DAY)!.items).toEqual(s.sessions[0]!.items);
    expect(engine.tidy(r.snapshot, now + 2 * DAY).sessions).toHaveLength(1);
  });
  test('only a typed weight, no other change: waiting work is not doubled', () => {
    const base = { ...fresh(), carry: [{ id: 'russian-twist' as const, sets: 2 }] };
    const first = engine.upcoming(base, now, 1)[0]!;
    expect(first.carried).toEqual(['russian-twist']);
    for (const extra of [{}, { before: first.items, carryBefore: base.carry }]) {
      const stored: Session = { ...first, ...extra, items: first.items.map((it, i) => i ? it : { ...it, override: kg(24) }) };
      let s: Snapshot = { ...base, sessions: [stored] };
      expect(engine.upcoming(s, now, 3).map((q) => q.carried)).toEqual([['russian-twist'], undefined, undefined]);
      s = end(work(start(s, now), now), now);
      expect(s.carry).toEqual([]);
    }
  });
});

test('many random weeks of changes: moved work is never lost or doubled', () => {
  let seed = 7;
  const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 30; run++) {
    let s: Snapshot = { ...fresh(), profile: { ...fresh().profile, daysPerWeek: ([2, 3, 4] as const)[run % 3]! } };
    s = { ...s, plan: engine.makePlan(s.profile, s.equipment, now) };
    let t = now;
    for (let k = 0; k < 12; k++, t += DAY) {
      s = engine.tidy(s, t);
      if (!engine.dueToday(s, t)) continue;
      const due = engine.dueToday(s, t)!;
      const waitingBefore = s.carry.map((c) => c.id);
      for (const id of waitingBefore) expect(ids(due)).toContain(id);
      const base = ids(plain(s, t, 1)[0]!);
      expect(ids(due).sort()).toEqual([...new Set([...base, ...waitingBefore])].sort());
      if (roll(2)) s = accept(s, ([10, 20, 30] as const)[roll(3)]!, t);
      if (roll(3) === 0) continue; // never started; tomorrow it has to be whole again
      const waiting = s.carry.filter((c) => !ids(engine.dueToday(s, t)!).includes(c.id));
      s = end(work(start(s, t), t), t + 36e5);
      expect(s.carry).toEqual(waiting);
    }
  }
}, 30_000);
