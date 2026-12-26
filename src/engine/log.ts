// Reading the training log.
import type { ExerciseId, Session, SessionItem, SetResult, Snapshot } from '../contracts/types.ts';
import { massOf } from './amounts.ts';

export interface Performance {
  session: Session;
  item: SessionItem;
  /** Working sets, without the tries of a first weight. */
  sets: SetResult[];
  /** Done with other equipment for one day, so it says nothing about the next weight. */
  borrowed: boolean;
}
export const working = (item: SessionItem): SetResult[] => item.results.filter((r) => !r.finding);
export const begun = (s: Snapshot): Session[] => s.sessions.filter((q) => q.status !== 'planned');

/** Working sets that moved something, for counting volume. */
export const volume = (item: SessionItem): SetResult[] => working(item).filter((r) => r.done > 0);

/** Every time this exercise was really done, oldest first. The order of the log counts, not the clock. */
export function performances(s: Snapshot, id: ExerciseId): Performance[] {
  const found: Performance[] = [];
  for (const session of begun(s)) for (const item of session.items) {
    if (item.prescription.exerciseId !== id) continue;
    const sets = working(item);
    if (sets.length === 0) continue;
    const planned = session.before?.find((b) => b.prescription.exerciseId === id)?.prescription.weight;
    const today = item.prescription.weight;
    found.push({ session, item, sets, borrowed: !!planned && !!today && massOf(planned) !== massOf(today) });
  }
  return found;
}
