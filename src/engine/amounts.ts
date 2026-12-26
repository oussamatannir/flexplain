// Exact weights. A mass is a whole number: hundredths of the entered unit times a whole factor, so no float dust can appear.
import type { Unit, Weight } from '../contracts/types.ts';

export type Mass = number;
/** One hundredth of a kg or lb, in 0.0000001 g. 1 lb = 0.45359237 kg exactly. */
const HUNDREDTH: Record<Unit, number> = { kg: 100_000_000, lb: 45_359_237 };

export const massOf = (w: Weight): Mass => Math.round(w.value * 100) * HUNDREDTH[w.unit];
export const hundredths = (m: Mass, unit: Unit): number => Math.round(m / HUNDREDTH[unit]);
export const toWeight = (m: Mass, unit: Unit): Weight => ({ value: hundredths(m, unit) / 100, unit });
export const say = (w: Weight): string => `${Math.round(w.value * 100) / 100} ${w.unit}`;
/** The mass that is left after taking off a percentage, rounded to a hundredth of the unit. */
export const lessPercent = (m: Mass, percent: number, unit: Unit): Mass =>
  Math.round((hundredths(m, unit) * (100 - percent)) / 100) * HUNDREDTH[unit];
/** How much heavier b is than a, in percent. */
export const percentUp = (a: Mass, b: Mass): number => ((b - a) * 100) / a;
export const within = (a: Mass, b: Mass, percent: number): boolean => (b - a) * 100 <= a * percent;

/** 12, 12 and 9 */
export const list = (parts: readonly (string | number)[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
