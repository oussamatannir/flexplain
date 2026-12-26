// "What changed today?": less time, other equipment, something sore.
import type { Change, ExerciseId, Instant, Rebuilt, Session, SessionItem, Snapshot } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { massOf, plural, say } from './amounts.ts';
import { dayOf } from './days.ts';
import { canDo, isLoaded, weightsFor } from './gear.ts';
import { FEWEST_SETS, secondsOfItems } from './goals.ts';
import { begun, volume, working } from './log.ts';
import { extraItem, replacement } from './prescribe.ts';
import { carryAfter, upcomingOn } from './schedule.ts';

const idOf = (it: SessionItem): ExerciseId => it.prescription.exerciseId;
const nameOf = (id: ExerciseId): string => exercise(id).name;
const started = (it: SessionItem): boolean => it.results.length > 0;
const withSets = (it: SessionItem, sets: number): SessionItem => ({ ...it, prescription: { ...it.prescription, sets } });

/** When the main muscles of a move were last trained, before this session. */
function lastTrained(s: Snapshot, session: Session, id: ExerciseId): number {
  const { main } = exercise(id);
  let latest = -Infinity;
  for (const q of begun(s)) if (q.id !== session.id) for (const it of q.items)
    if (exercise(idOf(it)).main.some((m) => main.includes(m))) for (const r of volume(it)) latest = Math.max(latest, r.at);
  return latest;
}

export function rebuild(s: Snapshot, session: Session, change: Change, now: Instant): Rebuilt {
  const changes: Rebuilt['changes'] = [];
  const waiting = carryAfter(s, session);
  const answer = (items: SessionItem[], carry: Rebuilt['carry'], advice: string | null): Rebuilt => ({ items, minutes: Math.ceil(secondsOfItems(items) / 60), changes, carry, advice });
  if (change.kind === 'time') return lessTime(s, session, change.minutes, now, changes, waiting, answer);

  if (change.kind === 'sore') {
    const items: SessionItem[] = [];
    for (const it of session.items) {
      const id = idOf(it);
      if (!exercise(id).loads.some((a) => change.areas.includes(a))) { items.push(it); continue; }
      const done = working(it).length;
      if (done >= it.prescription.sets) items.push(it);
      else if (done > 0) { items.push(withSets(it, done)); changes.push({ exerciseId: id, what: 'fewer-sets', text: `${nameOf(id)} stops here, because it loads the sore area.` }); }
      else changes.push({ exerciseId: id, what: 'dropped', text: `${nameOf(id)} is out today, because it loads the sore area.` });
    }
    const rest = items.length === 0 ? ' Nothing in this session leaves that area alone, so take a rest day.' : '';
    return answer(items, waiting, `If it is pain and not ordinary muscle soreness, stop and ask a health professional.${rest}`);
  }

  const { equipment } = change;
  const there: Snapshot = { ...s, equipment };
  const today = session.day;
  const taken = new Set(session.items.filter((it) => started(it) || canDo(idOf(it), equipment)).map(idOf));
  const items: SessionItem[] = [];
  for (const it of session.items) {
    const id = idOf(it);
    if (started(it)) { items.push(it); continue; }
    if (canDo(id, equipment)) {
      const old = it.override ?? it.prescription.weight;
      const same = !isLoaded(exercise(id)) || (old && weightsFor(id, equipment).some((w) => massOf(w) === massOf(old)));
      if (same) { items.push(it); continue; }
      const fresh = extraItem(there, id, it.prescription.sets, today);
      items.push(fresh);
      const weight = fresh.prescription.weight;
      if (old && weight) changes.push({ exerciseId: id, what: 'swapped', to: id, text: `${nameOf(id)} uses ${say(weight)} today in place of ${say(old)}.` });
      continue;
    }
    const other = replacement(s, id, equipment, taken);
    if (!other) { changes.push({ exerciseId: id, what: 'dropped', text: `${nameOf(id)} is out today. Nothing similar works with this equipment.` }); continue; }
    taken.add(other);
    items.push(extraItem(there, other, it.prescription.sets, today));
    changes.push({ exerciseId: id, what: 'swapped', to: other, text: `${nameOf(id)} becomes ${nameOf(other).toLowerCase()}, the same kind of movement.` });
  }
  return answer(items, waiting, null);
}

function lessTime(s: Snapshot, session: Session, minutes: number, now: Instant, changes: Rebuilt['changes'], waiting: Rebuilt['carry'],
  answer: (items: SessionItem[], carry: Rebuilt['carry'], advice: string | null) => Rebuilt): Rebuilt {
  const limit = minutes * 60;
  let items = [...session.items];
  const out = new Set<ExerciseId>();
  const tooLong = () => secondsOfItems(items) > limit;
  const drop = (it: SessionItem) => { items = items.filter((x) => x !== it); out.add(idOf(it)); };
  const free = (slot?: 'small' | 'core') => items.filter((it) => !started(it) && !it.skipped && (!slot || exercise(idOf(it)).slot === slot));
  for (const slot of ['small', 'core'] as const) while (tooLong() && items.length > 1 && free(slot).length > 0) drop(free(slot).at(-1)!);
  while (tooLong()) {
    const can = items.filter((it) => !it.skipped && it.prescription.sets > Math.max(FEWEST_SETS, working(it).length));
    const most = can.reduce<SessionItem | null>((a, b) => (a && a.prescription.sets > b.prescription.sets ? a : b), null);
    if (!most) break;
    items = items.map((it) => (it === most ? withSets(it, it.prescription.sets - 1) : it));
  }
  while (tooLong() && items.length > 1 && free().length > 0) drop(free().reduce((a, b) => (lastTrained(s, session, idOf(a)) > lastTrained(s, session, idOf(b)) ? a : b)));

  for (const it of items) {
    const old = session.items.find((x) => idOf(x) === idOf(it))!;
    if (it.prescription.sets < old.prescription.sets) changes.push({ exerciseId: idOf(it), what: 'fewer-sets', text: `${nameOf(idOf(it))}: ${plural(it.prescription.sets, 'set')} in place of ${old.prescription.sets}.` });
  }
  // Dropped work goes to the next session when that one has room, main moves first.
  const carry = [...waiting];
  if (out.size > 0) {
    const today = dayOf(now);
    const over: Session = { ...session, items, status: 'done', day: session.day < today ? today : session.day };
    const after: Snapshot = { ...s, carry: waiting, moved: {}, sessions: [...s.sessions.filter((q) => q.id !== session.id && q.status === 'done'), over] };
    const next = upcomingOn(after, today, 1)[0]!;
    const has = new Set(next.items.map(idOf));
    let room = (s.profile.minutes + 10) * 60 - secondsOfItems(next.items);
    for (const it of session.items.filter((x) => out.has(idOf(x)))) {
      const id = idOf(it);
      const name = nameOf(id);
      if (has.has(id)) { changes.push({ exerciseId: id, what: 'dropped', text: `${name} is out today. It is in your next session anyway.` }); continue; }
      let sets = it.prescription.sets;
      const time = (n: number) => secondsOfItems([extraItem(after, id, n, next.day)]);
      while (sets > FEWEST_SETS && time(sets) > room) sets--;
      if (time(sets) > room) { changes.push({ exerciseId: id, what: 'dropped', text: `${name} is left out this time. Your next session has no room for it.` }); continue; }
      room -= time(sets);
      carry.push({ id, sets });
      changes.push({ exerciseId: id, what: 'moved', text: `${name} moves to your next session, ${next.name}.` });
    }
  }
  const advice = tooLong() ? `The shortest version of this takes about ${plural(Math.ceil(secondsOfItems(items) / 60), 'minute')}. You can stop after ${minutes} and the rest is simply not counted.` : null;
  return answer(items, carry, advice);
}
