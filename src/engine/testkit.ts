// Helpers for the engine tests only. Not imported by the app.
import type { Day, Equipment, ExerciseId, Prescription, Profile, Session, SetResult, Snapshot, Unit, Weight } from '../contracts/types.ts';
import { engine } from './index.ts';

export const kg = (value: number): Weight => ({ value, unit: 'kg' });
export const lb = (value: number): Weight => ({ value, unit: 'lb' });
/** Noon on a local day, so tests do not depend on the time zone. */
export const at = (day: Day, hour = 12, minute = 0): number => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, hour, minute).getTime();
};
export const pairs = (from: number, to: number, step: number, unit: Unit = 'kg'): Equipment['dumbbells'] => {
  const list: Equipment['dumbbells'] = [];
  for (let value = from; value <= to; value += step) list.push({ weight: { value, unit }, count: 2 });
  return list;
};
export const plates = (unit: Unit, ...rows: [number, number][]) => rows.map(([value, n]) => ({ weight: { value, unit }, pairs: n }));
export const NOTHING: Equipment = { dumbbells: [], barbell: null, bench: 'none', pullUpBar: false };
export const GYM: Equipment = {
  dumbbells: pairs(2, 28, 2), bench: 'adjustable', pullUpBar: true,
  barbell: { bar: kg(20), plates: plates('kg', [1.25, 1], [2.5, 1], [5, 1], [10, 1], [15, 1], [20, 2]) },
};
export const PERSON: Profile = { goal: 'muscle', daysPerWeek: 3, minutes: 45, experience: 'some', unit: 'kg', body: 'male', known: {} };
export const START = at('2026-03-02');
export const person = (profile: Partial<Profile> = {}, equipment: Equipment = GYM): Snapshot =>
  engine.newSnapshot({ ...PERSON, ...profile }, equipment, START);

export type Did = [weight: Weight | null, done: number, left: SetResult['left']];
/** Adds a finished session with one exercise, as the engine itself would have prescribed it. */
export function did(s: Snapshot, id: ExerciseId, day: Day, sets: Did[], change: Partial<Prescription> = {}): Snapshot {
  const prescription: Prescription = { ...engine.prescribe(s, id, at(day)), exerciseId: id, finding: false, sets: sets.length, ...change };
  const results: SetResult[] = sets.map(([weight, done, left], i) => ({ weight, done, left, at: at(day, 12, i * 3) }));
  if (sets[0]?.[0] && change.weight === undefined) prescription.weight = sets[0][0];
  const session: Session = {
    id: `t${s.sessions.length + 1}`, template: s.sessions.length % s.plan.templates.length, name: 'Test', status: 'done', day,
    startedAt: at(day), finishedAt: at(day, 12, 40), items: [{ prescription, results }],
  };
  return { ...s, sessions: [...s.sessions, session] };
}
/** From + every change, worked out in whole hundredths. */
export const total = (p: Prescription): number | null => p.amount.from === null ? null
  : (Math.round(p.amount.from * 100) + p.reasons.reduce((sum, r) => sum + Math.round(r.delta * 100), 0)) / 100;
export const deltas = (p: Prescription) => p.reasons.filter((r) => r.delta !== 0).map((r) => [r.code, r.delta]);
export const FORBIDDEN = /\b(correct|correctly|safe|safely|injury|injuries|recovered|ready|diagnose)\b|[!\u2013\u2014]|undefined|NaN|null|\d\.\d{3}/i;
