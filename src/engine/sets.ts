// What comes next inside one exercise.
import type { Equipment, NextSet, SessionItem } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { massOf, say, toWeight, type Mass } from './amounts.ts';
import { isLoaded, Rack } from './gear.ts';
import { working } from './log.ts';

const TRY_REPS = 8;
const MOST_TRIES = 5;

export function nextSet(item: SessionItem, equipment: Equipment): NextSet {
  const p = item.prescription;
  const done = working(item);
  if (item.skipped || done.length >= p.sets) return { kind: 'finished' };
  const setNumber = done.length + 1;
  const e = exercise(p.exerciseId);
  const last = done[done.length - 1];
  if (!isLoaded(e) || (!p.weight && !item.override)) {
    const short = last && last.done < p.target.low;
    return { kind: 'work', weight: null, setNumber, text: short ? (e.measure === 'seconds' ? 'Rest well, then hold as long as you can keep your shape.' : 'Rest well, then do as many as you can keep tidy.') : null };
  }
  const rack = new Rack(p.exerciseId, equipment);
  const name = (m: Mass) => say(weightOf(m));
  const weightOf = (m: Mass) => (rack.masses.includes(m) ? rack.weight(m) : item.override && massOf(item.override) === m ? item.override : done.find((r) => r.weight && massOf(r.weight) === m)?.weight ?? toWeight(m, p.weight?.unit ?? 'kg'));
  const range = p.target.low === p.target.high ? `${p.target.low}` : `${p.target.low} to ${p.target.high}`;

  let start: Mass = massOf(item.override ?? p.weight!);
  if (p.finding && !item.override) {
    const tries = item.results.filter((r) => r.finding && r.weight);
    const lastTry = tries[tries.length - 1];
    if (!lastTry && done.length === 0) return { kind: 'find', weight: p.weight!, tryNumber: 1, text: `Do ${TRY_REPS} reps, then say how many more you could have done.` };
    if (lastTry) {
      const tried = massOf(lastTry.weight!);
      const light = lastTry.left === 4 && lastTry.done >= TRY_REPS;
      const up = light && tries.length < MOST_TRIES ? rack.upWhileFinding(tried) : null;
      if (up !== null && done.length === 0) return { kind: 'find', weight: rack.weight(up), tryNumber: tries.length + 1, text: `4 or more left, so try ${name(up)}. Again ${TRY_REPS} reps.` };
      start = lastTry.done < TRY_REPS ? rack.down(tried) ?? tried : tried;
      if (done.length === 0) return { kind: 'found', weight: weightOf(start), text: `${name(start)} is your weight for today. Now ${p.sets} sets of ${range}.` };
    }
  }
  if (!last?.weight) return { kind: 'work', weight: weightOf(start), setNumber, text: null };
  // A weight typed after the first set, and not used yet, wins over what was lifted so far.
  if (item.override && !done.some((r) => r.weight && massOf(r.weight) === start) && last.done >= p.target.low) return { kind: 'work', weight: item.override, setNumber, text: null };
  const used = massOf(last.weight);
  if (last.done >= p.target.low) return { kind: 'work', weight: weightOf(used), setNumber, text: null };
  const down = rack.down(used);
  if (down === null) return { kind: 'work', weight: weightOf(used), setNumber, text: `${name(used)} is your lightest weight. Rest well and do what you can.` };
  return { kind: 'work', weight: rack.weight(down), setNumber, text: `That was under ${p.target.low} reps, so try ${name(down)} for the next set.` };
}
