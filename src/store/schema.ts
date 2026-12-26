// The exact shape of saved data. Anything unknown, missing or out of bounds is refused, both when reading and when saving.
import { z } from 'zod';
import type { ExerciseId, Session, Snapshot, TargetId } from '../contracts/types.ts';
import { EXERCISES, TARGET_MUSCLES } from '../content/exercises.ts';
import { isDay } from '../engine/days.ts';

// The security rules of the site forbid building code from text, which zod would otherwise try for speed.
z.config({ jitless: true });

const whole = (max: number) => z.number().int().min(0).max(max);
const text = z.string().max(1000);
const day = z.string().max(10).refine(isDay);
const instant = whole(8.64e15);
const amount = z.number().min(-100_000).max(100_000);
const unit = z.enum(['kg', 'lb']);
const weight = z.strictObject({ value: z.number().min(0).max(10_000), unit });
const exerciseId = z.enum(EXERCISES.map((e) => e.id) as [ExerciseId, ...ExerciseId[]]);
const oneOf = <T extends number>(...list: T[]) => z.union(list.map((v) => z.literal(v)));
const carry = z.array(z.strictObject({ id: exerciseId, sets: whole(20) })).max(100);

const profile = z.strictObject({
  goal: z.enum(['strength', 'muscle', 'fitness']),
  daysPerWeek: oneOf(2, 3, 4),
  minutes: oneOf(20, 30, 45, 60),
  experience: z.enum(['new', 'some', 'regular']),
  unit,
  body: z.enum(['male', 'female']),
  known: z.partialRecord(exerciseId, weight),
});
const equipment = z.strictObject({
  dumbbells: z.array(z.strictObject({ weight, count: oneOf(1, 2) })).max(200),
  barbell: z.strictObject({ bar: weight, plates: z.array(z.strictObject({ weight, pairs: whole(100) })).max(50) }).nullable(),
  bench: z.enum(['none', 'flat', 'adjustable']),
  pullUpBar: z.boolean(),
});
const target = z.strictObject({ wanted: z.number().min(0).max(1000), planned: z.number().min(0).max(1000) });
const plan = z.strictObject({
  createdAt: instant,
  templates: z.array(z.strictObject({
    name: text.min(1),
    exercises: z.array(z.strictObject({ id: exerciseId, sets: whole(20).min(1) })).min(1).max(30),
  })).min(1).max(7),
  targets: z.strictObject(Object.fromEntries(Object.keys(TARGET_MUSCLES).map((id) => [id, target])) as Record<TargetId, typeof target>),
  notes: z.array(text).max(50),
});
const prescription = z.strictObject({
  exerciseId,
  sets: whole(20),
  target: z.strictObject({ low: whole(10_000), high: whole(10_000) }),
  required: whole(10_000),
  restSeconds: whole(3600),
  weight: weight.nullable(),
  finding: z.boolean(),
  amount: z.strictObject({ from: amount.nullable(), to: amount.nullable(), unit: z.enum(['kg', 'lb', 's', 'reps']) }),
  last: day.nullable(),
  headline: text,
  reasons: z.array(z.strictObject({
    code: z.enum(['ready', 'easy', 'not-yet', 'too-heavy', 'time-away', 'your-change', 'fits-equipment', 'big-jump', 'first-find',
      'known', 'harder-version', 'easier-version', 'more-reps', 'more-sets', 'longer-hold']),
    title: text,
    detail: text,
    delta: amount,
  })).max(20),
});
const item = z.strictObject({
  prescription,
  override: weight.optional(),
  results: z.array(z.strictObject({
    weight: weight.nullable(),
    done: whole(100_000),
    left: oneOf(0, 1, 2, 3, 4).nullable(),
    finding: z.boolean().optional(),
    at: instant,
  })).max(200),
  skipped: z.boolean().optional(),
});
const session: z.ZodType<Session> = z.strictObject({
  id: z.string().min(1).max(100),
  template: whole(6),
  name: text,
  status: z.enum(['planned', 'active', 'done']),
  day,
  startedAt: instant.nullable(),
  finishedAt: instant.nullable(),
  items: z.array(item).max(50),
  before: z.array(item).max(50).optional(),
  carryBefore: carry.optional(),
  carried: z.array(exerciseId).max(50).optional(),
});

export const snapshotSchema: z.ZodType<Snapshot> = z.strictObject({
  profile,
  equipment,
  plan,
  sessions: z.array(session).max(20_000).refine((list) => new Set(list.map((q) => q.id)).size === list.length),
  moved: z.record(z.string().regex(/^\d{1,4}$/), day) as unknown as z.ZodType<Snapshot['moved']>,
  carry,
  settings: z.strictObject({ motion: z.enum(['system', 'reduced']), sound: z.boolean(), lastBackupAt: instant.nullable() }),
});

/** The checked copy, or null when anything is off. */
export function check(data: unknown): Snapshot | null {
  try {
    const r = snapshotSchema.safeParse(data);
    return r.success ? r.data : null;
  } catch { return null; }
}

/** The same, but sessions equal to ones checked before are not checked again. Keeps saving a set quick after years of training. */
export function checkAgainst(data: Snapshot, before: readonly Session[]): Snapshot | null {
  try {
    const old = new Map(before.map((q) => [q.id, q]));
    const seen = new Map<string, Session>();
    const fresh = data.sessions.filter((q) => {
      const o = old.get(q.id);
      if (!o || seen.has(q.id) || JSON.stringify(o) !== JSON.stringify(q)) return true;
      seen.set(q.id, o);
      return false;
    });
    const r = check({ ...data, sessions: fresh });
    if (!r || fresh.some((q) => seen.has(q.id))) return null;
    const checked = new Map(r.sessions.map((q) => [q.id, q]));
    return { ...r, sessions: data.sessions.map((q) => (seen.get(q.id) ?? checked.get(q.id))!) };
  } catch { return null; }
}
