// Bodyweight moves and holds: reps first, then sets, then the harder version.
import type { Day, ExerciseId, Prescription, Reason, ReasonCode, Snapshot } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { list, plural } from './amounts.ts';
import { FEWEST_SETS, HOLD, MOST_REPS, rangeFor, restFor, sameWork } from './goals.ts';
import { begun, type Performance, performances, working } from './log.ts';
import { type Context, timeAway } from './progress.ts';

const least = (p: Performance) => Math.min(...p.sets.map((r) => r.done));
const complete = (p: Performance) => p.sets.length >= p.item.prescription.sets;
const reached = (p: Performance, n: number) => complete(p) && least(p) >= n;
const under = (p: Performance, low: number) => p.sets.filter((r) => r.done < low).length >= Math.min(2, p.item.prescription.sets);
const extraSets = (ctx: Context) => Math.max(0, ctx.most - ctx.sets);

/** How often the user came back from the harder version to this one. */
function returns(s: Snapshot, id: ExerciseId, ctx: Context): number {
  const { harder } = exercise(id);
  if (!harder) return 0;
  const together = sameWork(exercise(id), exercise(harder));
  let count = 0;
  let before: ExerciseId | null = null;
  for (const q of begun(s)) {
    if (ctx.template !== null && !(together ? ctx.places.has(q.template) : q.template === ctx.template)) continue;
    for (const it of q.items) {
      const now = it.prescription.exerciseId;
      if (!ctx.versions.has(now) || working(it).length === 0) continue;
      if (before === harder && now === id) count++;
      before = now;
    }
  }
  return count;
}

interface Standing { low: number; high: number; goal: number; harder: ExerciseId | null; level: number; came: number }
/** What has to be reached before this move changes, and how many sets were earned so far. */
function standing(s: Snapshot, id: ExerciseId, ctx: Context, log: readonly Performance[]): Standing {
  const e = exercise(id);
  const { low, high } = rangeFor(e, s.profile.goal);
  const came = returns(s, id, ctx);
  const harder = e.harder && ctx.versions.has(e.harder) && came < 3 ? e.harder : null;
  const goal = e.measure === 'seconds' ? high : harder ? high + 3 * came : Math.max(MOST_REPS, high);
  return { low, high, goal, harder, came, level: log.filter((p) => reached(p, high)).length };
}

export interface Move { id: ExerciseId; reason: { code: ReasonCode; title: string; detail: string } | null }
/** Whether the next session keeps this version, or takes the easier or harder one. */
export function nextVersion(s: Snapshot, id: ExerciseId, today: Day, ctx: Context): Move {
  const stay = { id, reason: null };
  const log = performances(s, id);
  const last = log[log.length - 1];
  if (!last || timeAway(log, today)) return stay;
  const e = exercise(id);
  const st = standing(s, id, ctx, log);
  const before = log[log.length - 2];
  if (e.easier && ctx.versions.has(e.easier) && before && under(last, st.low) && under(before, st.low)) {
    const easier = exercise(e.easier);
    return { id: easier.id, reason: { code: 'easier-version', title: `${e.name} stayed under ${st.low} twice`, detail: `So you take the easier version, ${easier.name.toLowerCase()}, and build up again.` } };
  }
  if (st.harder && reached(last, st.goal) && st.level > extraSets(ctx)) {
    const harder = exercise(st.harder);
    return { id: harder.id, reason: { code: 'harder-version', title: `You did ${plural(last.sets.length, 'set')} of ${st.goal} or more`, detail: `${e.name} has done its job, so you move on to ${harder.name.toLowerCase()}.` } };
  }
  return stay;
}

export function bodyweight(s: Snapshot, id: ExerciseId, today: Day, ctx: Context, why: Move['reason'] = null): Prescription {
  const e = exercise(id);
  const hold = e.measure === 'seconds';
  const unit = hold ? 's' : 'reps';
  const range = rangeFor(e, s.profile.goal);
  const log = performances(s, id);
  const last = log[log.length - 1];
  const reasons: Reason[] = [];
  const cap = hold ? HOLD.high : Math.max(MOST_REPS, range.high);
  // More than the most ever asked for counts as that.
  const from = last ? Math.min(cap, least(last)) : null;
  let to = from ?? range.low;
  const add = (code: ReasonCode, title: string, detail: string, delta = 0) => { reasons.push({ code, title, detail, delta }); to += delta; };
  let sets = ctx.sets;
  const build = (headline: string): Prescription => ({
    exerciseId: id, sets, target: { low: Math.min(range.low, to), high: hold ? range.high : Math.max(range.high, to) },
    required: Math.max(hold ? range.high : Math.max(range.high, to), last || why ? standing(s, id, ctx, log).goal : range.high),
    restSeconds: restFor(e, s.profile.goal), weight: null, finding: false, amount: { from, to, unit }, last: last?.session.day ?? null, headline, reasons,
  });
  const what = hold ? 'seconds' : 'reps';

  if (!last || from === null) {
    if (why) add(why.code, why.title, why.detail);
    else add('first-find', 'First time for this move', hold ? `Hold for ${to} seconds. It grows from there.` : `Aim for ${to} reps on every set. It grows from there.`);
    return build(why ? (why.code === 'harder-version' ? 'You earned the harder version.' : 'An easier version, to build up again.') : 'First time. Start at the low end.');
  }
  const st = standing(s, id, ctx, log);
  sets = Math.max(ctx.sets, Math.min(ctx.most, ctx.sets + st.level));
  const did = hold ? `You held ${list(last.sets.map((r) => r.done))} seconds` : `You did ${list(last.sets.map((r) => r.done))} reps`;

  if (why) {
    add(why.code, why.title, why.detail, Math.min(cap, Math.max(from, why.code === 'harder-version' ? range.low : 1)) - from);
    return build(why.code === 'harder-version' ? 'You earned the harder version.' : 'An easier version, to build up again.');
  }
  const away = timeAway(log, today);
  if (away) {
    const less = (from * (100 - away.percent)) / 100;
    const goal = Math.min(cap, Math.max(Math.min(from, hold ? HOLD.step : 1), hold ? Math.floor(less / HOLD.step) * HOLD.step : Math.floor(less)));
    add('time-away', `${away.days} days since you did this`, `After ${away.percent === 10 ? 'two weeks' : 'four weeks'} or more away you restart with ${away.percent} percent less, rounded down.`, goal - from);
    sets = ctx.sets;
    return build(goal < from ? `Fewer ${what} after a break.` : 'Same again after a break.');
  }
  const before = log[log.length - 2];
  const struggling = under(last, range.low) && !!before && under(before, range.low);
  if (struggling) sets = Math.min(sets, FEWEST_SETS);
  if (!complete(last)) {
    add('not-yet', `You did ${last.sets.length} of ${plural(last.item.prescription.sets, 'set')}`, `Finish every set and the ${what} can go up.`);
    return build('Same as last time. Try to finish every set.');
  }
  const grown = hold ? Math.min(cap, (Math.floor(from / HOLD.step) + 1) * HOLD.step) : Math.min(cap, from + 1);
  if (from >= range.high && st.level <= extraSets(ctx)) {
    add('more-sets', did, `That is the top of your range, so you do ${plural(sets, 'set')} now.`);
    return build('One more set this time.');
  }
  if (from >= cap || (hold && from >= range.high)) {
    add(hold ? 'longer-hold' : 'more-reps', did, hold ? 'Longer holds add little, so you stay here.' : 'That is enough reps. Lower yourself more slowly to make it harder.');
    return build(hold ? 'You reached the longest hold.' : 'You reached the top of this move.');
  }
  if (hold) {
    add('longer-hold', did, `Holds grow by ${HOLD.step} seconds, up to ${HOLD.high}.`, grown - from);
    return build(grown - from === HOLD.step ? 'Five seconds longer than last time.' : 'A little longer than last time.');
  }
  if (struggling) add('too-heavy', did, `Under ${range.low} twice in a row, so you do ${plural(sets, 'set')} and add one rep at a time.`, 1);
  else {
    const goal = st.goal > range.high && from >= range.high ? (st.came > 0 && st.harder ? `You need ${st.goal} on every set before you try ${exercise(st.harder).name.toLowerCase()} again.` : `Aim for ${grown} on every set.`) : `Aim for ${grown} on every set.`;
    add('more-reps', did, goal, 1);
    const easy = last.sets.every((r) => r.left === null || r.left >= 2) && last.sets[last.sets.length - 1]!.left === 4;
    if (easy && to < range.high) add('easy', 'The last set felt easy', 'You said 4 or more reps were left, so you add one more.', 1);
  }
  return build(to - from > 1 ? 'Two more reps than last time.' : 'One more rep than last time.');
}
