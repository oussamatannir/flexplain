import { expect, test } from 'vitest';
import { EXERCISES, exercise } from './exercises.ts';

test('27 entries: 26 exercises and the slow lowering version of the chin-up', () => {
  expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(27);
});
test('easier and harder versions point at each other and need the same equipment', () => {
  for (const e of EXERCISES) if (e.harder) {
    expect(exercise(e.harder).load).toBe(e.load);
    expect(exercise(e.harder).easier).toBe(e.id);
  }
});
test('no muscle is both main and helper', () => {
  for (const e of EXERCISES) expect(e.main.filter((m) => e.help.includes(m))).toEqual([]);
});
