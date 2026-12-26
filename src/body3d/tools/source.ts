// A short sum of everything the stored poses are made from, to notice when they are out of date.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

export function sourceOf(): string {
  const moves = new URL('../../content/movements/', import.meta.url), sum = createHash('sha256');
  const files = [...readdirSync(moves).filter((f) => f.endsWith('.json') || f === 'ready.ts').sort().map((f) => new URL(f, moves)),
    ...['bake.ts', 'movement.ts', 'reach.ts', 'rig.ts', 'male.json'].map((f) => new URL(`../${f}`, import.meta.url))];
  for (const f of files) sum.update(readFileSync(f, 'utf8').replaceAll('\r', ''));
  return sum.digest('hex').slice(0, 16);
}
