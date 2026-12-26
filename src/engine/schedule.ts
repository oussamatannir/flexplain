// Sessions are a queue. Days are worked out from what was done, and never lie in the past.
import type { Day, ExerciseId, Instant, Session, SessionItem, Snapshot } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { addDays, dayOf, daysBetween, isDay } from './days.ts';
import { extraItem, itemsFor, nextTemplate, sessionsDone } from './prescribe.ts';

type Carry = Snapshot['carry'];
const idsOf = (items: readonly SessionItem[]): ExerciseId[] => items.map((it) => it.prescription.exerciseId);

/** A session the user changed before starting it counts until its day has passed. A far future day means the clock was wrong. */
const stands = (s: Snapshot, q: Session, today: Day): boolean => {
  const ahead = daysBetween(today, q.day);
  return ahead >= 0 && (ahead <= 1 || s.moved[0] === q.day);
};
export function tidyOn(s: Snapshot, today: Day): Snapshot {
  const passed = s.sessions.filter((q) => q.status === 'planned' && !stands(s, q, today));
  if (passed.length === 0) return s;
  return { ...s, sessions: s.sessions.filter((q) => !passed.includes(q)), carry: passed.find((q) => q.carryBefore)?.carryBefore ?? s.carry };
}
/** Work that still waits once this session is over. What the session contains is used up. */
export const carryAfter = (s: Snapshot, q: Session): Carry => {
  const used = new Set<ExerciseId>([...idsOf(q.items), ...(q.carryBefore ? [] : q.carried ?? [])]);
  return s.carry.filter((c) => !used.has(c.id));
};

interface Held { day: Day; ids: ExerciseId[] }
const bigMuscles = (ids: readonly ExerciseId[]) => new Set(ids.map(exercise).filter((e) => e.slot !== 'core').flatMap((e) => e.main));
const share = (a: readonly ExerciseId[], b: readonly ExerciseId[]): boolean => {
  const muscles = bigMuscles(a);
  return [...bigMuscles(b)].some((m) => muscles.has(m));
};
/** The first day from `from` on that leaves the same muscles a day of rest and keeps to the number of days a week. */
function firstDay(from: Day, ids: readonly ExerciseId[], held: readonly Held[], perWeek: number): Day {
  for (let n = 0; n < 60; n++) {
    const day = addDays(from, n);
    const gaps = held.map((h) => ({ gap: daysBetween(h.day, day), same: share(h.ids, ids) }));
    if (gaps.some((g) => g.gap <= 0 || (g.same && g.gap < (perWeek === 2 ? 3 : 2)))) continue;
    if (gaps.filter((g) => g.gap < 7).length >= perWeek) continue;
    if (gaps.some((g) => g.gap === 1) && gaps.some((g) => g.gap === 2)) continue;
    return day;
  }
  return from;
}
/** Days already used. Days far ahead of today come from a wrong clock and are left out. */
const heldDays = (s: Snapshot, today: Day): Held[] => s.sessions
  .filter((q) => q.status !== 'planned' && daysBetween(today, q.day) <= 1).slice(-14)
  .map((q) => ({ day: q.day, ids: idsOf(q.items) }));

export function upcomingOn(raw: Snapshot, today: Day, count: number): Session[] {
  const s = tidyOn(raw, today);
  const stored = s.sessions.find((q) => q.status === 'planned') ?? null;
  const active = s.sessions.findLast((q) => q.status === 'active') ?? null;
  const holder = stored ?? active;
  const carry = holder ? carryAfter(s, holder) : s.carry;
  // `moved` counts from the session still to be finished, so an active one takes the first number.
  const shift = active ? 1 : 0;
  const held = heldDays(s, today);
  const list: Session[] = [];
  if (stored && count > 0) {
    list.push(stored);
    held.push({ day: stored.day, ids: idsOf(stored.items) });
  }
  const templates = s.plan.templates.length;
  const first = stored ? (stored.template + 1) % templates : nextTemplate(s);
  const done = sessionsDone(s) + (active ? 1 : 0);
  let highest = 0;
  for (const q of s.sessions) highest = Math.max(highest, Number(/^s(\d+)$/.exec(q.id)?.[1] ?? 0));
  for (let n = list.length, k = 0; n < count; n++, k++) {
    const template = (first + k) % templates;
    const before = list[list.length - 1]?.day;
    const from = before ? addDays(before, 1) : today;
    const planned = s.plan.templates[template]!.exercises.map((x) => x.id);
    const picked = s.moved[n + shift];
    const day = picked ? (picked < from ? from : picked) : firstDay(from, planned, held, s.profile.daysPerWeek);
    const items = itemsFor(s, template, day, done + n);
    const session: Session = { id: `s${highest + k + 1}`, template, name: s.plan.templates[template]!.name, status: 'planned', day, startedAt: null, finishedAt: null, items };
    if (k === 0) {
      const extra = carry.filter((c) => !idsOf(items).includes(c.id));
      if (extra.length > 0) {
        items.push(...extra.map((c) => extraItem(s, c.id, c.sets, day)));
        session.carried = extra.map((c) => c.id);
      }
    }
    held.push({ day, ids: idsOf(items) });
    list.push(session);
  }
  return list;
}

export const upcoming = (s: Snapshot, now: Instant, count: number): Session[] => upcomingOn(s, dayOf(now), count);
export const tidy = (s: Snapshot, now: Instant): Snapshot => tidyOn(s, dayOf(now));
export function dueToday(s: Snapshot, now: Instant): Session | null {
  if (s.sessions.some((q) => q.status === 'active')) return null;
  const next = upcoming(s, now, 1)[0];
  return next && next.day === dayOf(now) ? next : null;
}

export function finish(s: Snapshot, sessionId: string, now: Instant): Snapshot {
  const session = s.sessions.find((q) => q.id === sessionId);
  if (!session || session.status === 'done') return s;
  const moved: Snapshot['moved'] = {};
  for (const [n, day] of Object.entries(s.moved)) if (Number(n) > 0) moved[Number(n) - 1] = day;
  return { ...s, moved, carry: carryAfter(s, session), sessions: s.sessions.map((q) => (q === session ? { ...q, status: 'done', finishedAt: now } : q)) };
}

export function moveSession(raw: Snapshot, index: number, day: Day, now: Instant): { snapshot: Snapshot; warning: string | null } {
  const today = dayOf(now);
  const refuse = (warning: string) => ({ snapshot: raw, warning });
  if (!isDay(day)) return refuse('Pick a day from the calendar.');
  if (day < today) return refuse('That day has passed. Pick today or later.');
  if (daysBetween(today, day) > 365) return refuse('Pick a day within the next year.');
  if (!Number.isInteger(index) || index < 0 || index > 40) return refuse('That session is not in the plan.');
  const s = tidyOn(raw, today);
  const list = upcomingOn(s, today, index + 1);
  const session = list[index]!;
  const earlier = list[index - 1];
  if (earlier && day <= earlier.day) return refuse(`${earlier.name} comes first. Pick a day after it, or move that one first.`);
  const shift = s.sessions.some((q) => q.status === 'active') ? 1 : 0;
  const snapshot: Snapshot = {
    ...s, moved: { ...s.moved, [index + shift]: day },
    sessions: s.sessions.map((q) => (q.status === 'planned' && q.id === session.id ? { ...q, day } : q)),
  };
  const ids = idsOf(session.items);
  const next = upcomingOn(snapshot, today, index + 2)[index + 1]!;
  const near = [...heldDays(s, today), ...list.slice(0, index).map((q) => ({ day: q.day, ids: idsOf(q.items) })), { day: next.day, ids: idsOf(next.items) }]
    .filter((h) => Math.abs(daysBetween(h.day, day)) <= 1 && share(h.ids, ids));
  const same = near.some((h) => h.day === day);
  return { snapshot, warning: near.length === 0 ? null : same ? 'You already trained these muscles that day. You can still do it, but a rest day helps them grow.'
    : 'This trains the same muscles on back-to-back days. You can still do it, but a rest day in between works better.' };
}
