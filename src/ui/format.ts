import { exercise } from '../content/exercises.ts';
import type { Day, ExerciseId, Prescription, SessionItem, SetResult, Weight } from '../contracts/types.ts';

export const num = (n: number) => String(Math.round(n * 100) / 100);
export const big = (n: number) => Math.round(n).toLocaleString('en-GB');
export const weight = (w: Weight) => `${num(w.value)} ${w.unit}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const list = (parts: string[]) =>
  parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
export const signed = (n: number, unit: string) => (n ? `${n > 0 ? '+' : '\u2212'}${num(Math.abs(n))} ${unit}` : 'no change');
export const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const lowerFirst = (s: string) => (/^(Romanian|Russian)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
/** "Barbell bench press" -> "bench press", for headlines. */
export const nameList = (names: string[]) => list(names.map((n, i) => (i ? n.toLowerCase() : n)));
export const shortName = (id: ExerciseId) => lowerFirst(exercise(id).name.replace(/^(Barbell|Dumbbell) /, ''));
export const clock = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Days are local calendar days. Noon avoids trouble when the clocks change.
export const dateOf = (day: Day) => {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const dayString = (d: Date): Day =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (day: Day, n: number): Day => {
  const d = dateOf(day);
  d.setDate(d.getDate() + n);
  return dayString(d);
};
export const daysBetween = (a: Day, b: Day) => Math.round((dateOf(b).getTime() - dateOf(a).getTime()) / 864e5);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const weekday = (day: Day) => WEEKDAYS[dateOf(day).getDay()]!;
export const shortDate = (day: Day) => `${dateOf(day).getDate()} ${MONTHS[dateOf(day).getMonth()]!.slice(0, 3)}`;
export const longDate = (day: Day) => `${weekday(day)} ${dateOf(day).getDate()} ${MONTHS[dateOf(day).getMonth()]}`;
/** "today", "tomorrow", "on Thursday", "on 3 Jan". */
export const when = (day: Day, today: Day) => {
  const n = daysBetween(today, day);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return n > 1 && n < 7 ? `on ${weekday(day)}` : `on ${shortDate(day)}`;
};
export const ago = (day: Day, today: Day) => {
  const n = daysBetween(day, today);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
};

const range = (p: Prescription) => (p.target.low === p.target.high ? `${p.target.high}` : `${p.target.low} to ${p.target.high}`);
export const targetText = (p: Prescription) => {
  const e = exercise(p.exerciseId);
  return `${range(p)} ${e.measure === 'seconds' ? 'seconds' : 'reps'}${e.perSide ? ' each side' : ''}`;
};
export const dose = (p: Prescription) => {
  const e = exercise(p.exerciseId);
  if (p.finding) return 'A few tries to find your weight';
  return e.measure === 'seconds'
    ? `${plural(p.sets, 'hold')} of ${range(p)} seconds`
    : `${plural(p.sets, 'set')} of ${range(p)}${e.perSide ? ' each side' : ''}`;
};
/** The one number a row shows. */
export const headlineValue = (item: SessionItem): { n: string; unit: string } => {
  const p = item.prescription;
  const w = item.override ?? p.weight;
  if (w) return { n: num(w.value), unit: w.unit };
  if (p.amount.to !== null) return { n: num(p.amount.to), unit: p.amount.unit };
  return { n: num(p.target.high), unit: exercise(p.exerciseId).measure === 'seconds' ? 's' : 'reps' };
};
export const amountText = (p: Prescription) => (p.amount.to === null ? targetText(p) : `${num(p.amount.to)} ${p.amount.unit}`);
export const working = (item: SessionItem): SetResult[] => item.results.filter((r) => !r.finding);
