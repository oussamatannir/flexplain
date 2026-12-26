// Calendar days. An instant is turned into the user's local day once; after that only whole days are counted,
// so daylight saving, midnight and time zones cannot shift a result.
import type { Day, Instant } from '../contracts/types.ts';

const MS = 86_400_000;
const two = (n: number) => String(n).padStart(2, '0');
export const dayOf = (now: Instant): Day => {
  const d = new Date(now);
  return `${String(d.getFullYear()).padStart(4, '0')}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const number = (day: Day): number => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / MS);
};
const fromNumber = (n: number): Day => new Date(n * MS).toISOString().slice(0, 10);
export const isDay = (day: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(number(day)) && fromNumber(number(day)) === day;
export const addDays = (day: Day, n: number): Day => fromNumber(number(day) + n);
export const daysBetween = (from: Day, to: Day): number => number(to) - number(from);
/** Weeks start on Monday. */
export const weekStart = (day: Day): Day => addDays(day, -((number(day) + 3) % 7));
/** An instant on a local day, for the example person. */
export const instantOn = (day: Day, hour: number, minute: number): Instant => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, hour, minute).getTime();
};
