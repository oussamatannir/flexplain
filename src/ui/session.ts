// Bookkeeping around a session. No training rules in here: those come from the engine.
import type { Equipment, ExerciseId, Instant, Profile, Rebuilt, Session, SessionItem, SetResult, Snapshot, Weight } from '../contracts/types.ts';
import { engine } from './deps.ts';

type Edit = (s: Snapshot) => Snapshot;
export const activeSession = (s: Snapshot) => s.sessions.find((x) => x.status === 'active') ?? null;
const put = (s: Snapshot, session: Session): Snapshot => ({
  ...s, sessions: s.sessions.some((x) => x.id === session.id) ? s.sessions.map((x) => (x.id === session.id ? session : x)) : [...s.sessions, session],
});
const editItem = (id: string, index: number, fn: (i: SessionItem) => SessionItem): Edit => (s) => ({
  ...s, sessions: s.sessions.map((x) => (x.id === id ? { ...x, items: x.items.map((i, n) => (n === index ? fn(i) : i)) } : x)),
});

/** Keeps today's session as the user changed it, before it starts. */
const keepPlanned = (session: Session, now: Instant): Edit => (s) => put(s, { ...session, status: 'planned', day: engine.dayOf(now) });
export const overridePlanned = (session: Session, id: ExerciseId, weight: Weight | undefined, now: Instant) =>
  keepPlanned({ ...session, items: session.items.map((i) => (i.prescription.exerciseId === id ? { ...i, override: weight } : i)) }, now);
/** Session as it was before "What changed today?". Every new change starts from this one. */
export const original = (session: Session): Session => (session.before ? { ...session, items: session.before, before: undefined } : session);
export const acceptRebuild = (session: Session, r: Rebuilt, now: Instant): Edit => (s) => ({
  ...keepPlanned({ ...session, items: r.items, before: session.before ?? session.items, carryBefore: session.carryBefore ?? s.carry }, now)(s),
  carry: r.carry,
});
export const undoRebuild = (session: Session, now: Instant): Edit => (s) => ({
  ...keepPlanned({ ...original(session), carryBefore: undefined }, now)(s), carry: session.carryBefore ?? s.carry,
});
export const start = (session: Session, now: Instant): Edit => (s) =>
  (activeSession(s) ? s : put(s, { ...session, status: 'active', day: engine.dayOf(now), startedAt: now }));

export const log = (id: string, item: number, r: SetResult) => editItem(id, item, (i) => ({ ...i, skipped: false, results: [...i.results, r] }));
export const dropLast = (id: string, item: number) => editItem(id, item, (i) => ({ ...i, results: i.results.slice(0, -1) }));
export const useWeight = (id: string, item: number, weight: Weight | undefined) => editItem(id, item, (i) => ({ ...i, override: weight }));
export const skip = (id: string, item: number, skipped: boolean) => editItem(id, item, (i) => ({ ...i, skipped }));
/** Throws away a workout without a single set. */
export const discard = (id: string): Edit => (s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) });
export const newAnswers = (profile: Profile, equipment: Equipment, now: Instant): Edit => (s) => ({
  ...s, profile, equipment, plan: engine.makePlan(profile, equipment, now), moved: {},
  sessions: s.sessions.filter((x) => x.status !== 'planned'),
});
