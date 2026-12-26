// Two tabs can save the same person. Each tab remembers what it last knew (`base`), so a save can tell
// "this tab changed it" from "this tab has not heard about it yet", and no set is lost.
import type { Session, SessionItem, SetResult, Snapshot } from '../contracts/types.ts';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const pick = <T>(base: T | undefined, mine: T, theirs: T): T => (same(mine, base) ? theirs : mine);
const byKey = <T>(list: readonly T[], key: (x: T) => string): Map<string, T> => {
  const map = new Map<string, T>();
  for (const x of list) {
    let k = key(x);
    while (map.has(k)) k += '+';
    map.set(k, x);
  }
  return map;
};

/** Joins two lists. Things one side removed stay removed, unless the other side has changed them since. */
function join<T>(base: readonly T[], mine: readonly T[], theirs: readonly T[], key: (x: T) => string, both: (b: T | undefined, m: T, t: T) => T): T[] {
  const b = byKey(base, key);
  const m = byKey(mine, key);
  const t = byKey(theirs, key);
  const list: T[] = [];
  for (const [k, x] of m) {
    const other = t.get(k);
    if (other !== undefined) list.push(both(b.get(k), x, other));
    else if (!b.has(k) || !same(b.get(k), x)) list.push(x);
  }
  for (const [k, x] of t) if (!m.has(k) && (!b.has(k) || !same(b.get(k), x))) list.push(x);
  return list;
}

const results = (b: SetResult[] | undefined, m: SetResult[], t: SetResult[]) =>
  join(b ?? [], m, t, (r) => String(r.at), pick).sort((x, y) => x.at - y.at);

const item = (b: SessionItem | undefined, m: SessionItem, t: SessionItem): SessionItem =>
  ({ ...pick(b && { ...b, results: [] }, { ...m, results: [] }, { ...t, results: [] }), results: results(b?.results, m.results, t.results) });

function session(b: Session | undefined, m: Session, t: Session): Session {
  const outer = (q: Session) => ({ ...q, items: [] });
  // A finished session stays finished, whatever the slower tab thinks.
  const head = m.status !== t.status && (m.status === 'done' || t.status === 'done')
    ? (m.status === 'done' ? m : t) : pick(b && outer(b), outer(m), outer(t));
  return { ...head, items: join(b?.items ?? [], m.items, t.items, (x) => x.prescription.exerciseId, item) };
}

export function merge(base: Snapshot | null, mine: Snapshot, theirs: Snapshot): Snapshot {
  const known = new Set(base?.sessions.map((q) => q.id));
  const own = new Map(mine.sessions.map((q) => [q.id, q]));
  const taken = new Set([...own.keys(), ...theirs.sessions.map((q) => q.id)]);
  // Both tabs may have given the next free number to different sessions. The one saved first gets a new name.
  const others = theirs.sessions.map((q) => {
    const m = own.get(q.id);
    if (!m || known.has(q.id) || (m.day === q.day && m.template === q.template)) return q;
    let id = `${q.id}b`;
    while (taken.has(id)) id += 'b';
    taken.add(id);
    return { ...q, id };
  });
  return {
    profile: pick(base?.profile, mine.profile, theirs.profile),
    equipment: pick(base?.equipment, mine.equipment, theirs.equipment),
    plan: pick(base?.plan, mine.plan, theirs.plan),
    sessions: join(base?.sessions ?? [], mine.sessions, others, (q) => q.id, session)
      .sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0)),
    moved: pick(base?.moved, mine.moved, theirs.moved),
    carry: pick(base?.carry, mine.carry, theirs.carry),
    settings: pick(base?.settings, mine.settings, theirs.settings),
  };
}
