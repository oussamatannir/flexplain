import { existsSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { EXERCISES } from '../content/exercises.ts';
import { READY } from '../content/movements/ready.ts';
import { stillOf } from '../contracts/body3d.ts';
import list from './poses.json';
import { sourceOf } from './tools/source.ts';

const moves = list.moves as unknown as Record<string, { frames: number; duration: number; props: { kind: string }[]; turns: number[]; places: number[] }>;

test('stored poses belong to the movement files (if not: node src/body3d/tools/bake.mjs)', () => {
  expect(list.source).toBe(sourceOf());
  expect(Object.keys(moves).sort()).toEqual(['stand', ...READY].sort());
  const end = Math.max(...Object.values(moves).map((m) => m.places[0]! + m.places[1]!));
  expect(readFileSync('src/body3d/poses.bin').length).toBe(end);
});

test('every ready move is an exercise of the app and has a still picture of at most 40 KB', () => {
  const known = EXERCISES.map((e) => e.id);
  for (const id of READY) {
    expect(known).toContain(id);
    const file = `public/${stillOf(id)}`;
    expect(existsSync(file), file).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(40 * 1024);
  }
});

test('squat, hinge, push and pull are ready without equipment, with dumbbells and with a barbell; core without', () => {
  const has = (slot: string, load: string) => READY.some((id) => { const e = EXERCISES.find((x) => x.id === id)!; return e.slot === slot && e.load.startsWith(load); });
  for (const slot of ['squat', 'hinge', 'push', 'pull']) for (const load of ['none', 'dumbbell', 'barbell']) expect(has(slot, load), `${slot} ${load}`).toBe(true);
  expect(has('core', 'none')).toBe(true);
});
