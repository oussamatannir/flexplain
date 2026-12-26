// The next weight for an exercise done with dumbbells or a barbell.
import type { Day, Equipment, ExerciseId, Prescription, Reason, ReasonCode, Snapshot, Unit } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { hundredths, lessPercent, list, type Mass, massOf, percentUp, plural, say, toWeight, within } from './amounts.ts';
import { Rack } from './gear.ts';
import { FEWEST_SETS, rangeFor, restFor } from './goals.ts';
import { type Performance, performances } from './log.ts';
import { type Context, timeAway } from './progress.ts';

interface Judged {
  /** The weight the day was about. */
  weight: Mass;
  /** Set when the user went lighter during the session because it was too heavy. */
  downTo: Mass | null;
  tooHeavy: boolean;
  /** The session that looked for the first weight. Tired from the tries, so it does not count against a weight later. */
  finding: boolean;
  reps: number[];
}
function judge(p: Performance, low: number): Judged {
  const masses = p.sets.map((r) => (r.weight ? massOf(r.weight) : 0));
  const first = masses[0]!;
  const last = masses[masses.length - 1]!;
  const reps = p.sets.map((r) => r.done);
  const { finding } = p.item.prescription;
  if (last < first && p.sets.some((r, i) => masses[i]! > last && r.done < low)) return { weight: first, downTo: last, tooHeavy: true, finding, reps };
  let weight = first;
  const times = (m: Mass) => masses.filter((x) => x === m).length;
  for (const m of masses) if (times(m) > times(weight) || (times(m) === times(weight) && m < weight)) weight = m;
  const under = p.sets.filter((r, i) => masses[i]! <= weight && r.done < low).length;
  return { weight, downTo: null, tooHeavy: under >= 2, finding, reps };
}
const enoughLeft = (p: Performance) => p.sets.every((r) => r.left === null || r.left >= 2);
const complete = (p: Performance) => p.sets.length >= p.item.prescription.sets;
const reached = (p: Performance, j: Judged, reps: number) =>
  !j.tooHeavy && complete(p) && p.sets.every((r) => r.done >= reps && !!r.weight && massOf(r.weight) >= j.weight);

/** How the next weight can be earned from here. */
interface Gate { next: Mass | null; reps: number; closed: 'heaviest' | 'jump' | 'failed' | null; percent: number; fails: number }
function gate(rack: Rack, weight: Mass, high: number, past: readonly Judged[]): Gate {
  const next = rack.up(weight);
  if (next === null) return { next, reps: high + 6, closed: 'heaviest', percent: 0, fails: 0 };
  const percent = Math.ceil(percentUp(weight, next));
  const fails = failsAt(next, weight, past);
  const reps = high + (within(weight, next, 10) ? 0 : within(weight, next, 25) ? 3 : 6);
  // After a break the weight can land far lower. A weight that went well before is not out of reach, however big the step.
  const known = past.some((j) => !j.tooHeavy && j.weight >= next);
  if (!within(weight, next, 50) && !known) return { next, reps: high + 6, closed: 'jump', percent, fails };
  if (fails >= 3) return { next, reps: high + 6, closed: 'failed', percent, fails };
  return { next, reps: reps + 2 * fails, closed: null, percent, fails };
}
/** Tries at `next` that were too heavy, since the last time it went well. */
function failsAt(next: Mass, from: Mass, past: readonly Judged[]): number {
  let fails = 0;
  for (let i = past.length - 1; i >= 0; i--) {
    const j = past[i]!;
    if (j.tooHeavy && !j.finding && j.weight > from && j.weight <= next) fails++;
    else if (!j.tooHeavy && j.weight >= next) break;
  }
  return fails;
}

export function weighted(s: Snapshot, id: ExerciseId, today: Day, ctx: Context, equipment: Equipment = s.equipment): Prescription {
  const e = exercise(id);
  const range = rangeFor(e, s.profile.goal);
  const base = { exerciseId: id, sets: ctx.sets, target: range, required: range.high, restSeconds: restFor(e, s.profile.goal), finding: false };
  const rack = new Rack(id, equipment);
  const every = performances(s, id);
  const real = every.filter((p) => !p.borrowed);
  const log = real.length > 0 ? real : every;
  const last = log[log.length - 1];
  if (rack.masses.length === 0) {
    const need = e.load === 'barbell' ? 'a barbell' : e.load === 'dumbbell' ? 'a dumbbell' : 'a pair of dumbbells';
    return { ...base, weight: null, amount: { from: null, to: null, unit: s.profile.unit }, last: last?.session.day ?? null,
      headline: `This one needs ${need}.`, reasons: [{ code: 'fits-equipment', title: 'Not in your equipment list', detail: `Add ${need} in Settings to use this move.`, delta: 0 }] };
  }

  // Each step moves the weight to `to`; the difference to the step before is what the user sees.
  const steps: { code: ReasonCode; title: string; detail: string; to: Mass }[] = [];
  let at: Mass = 0;
  const step = (code: ReasonCode, title: string, detail: string, to: Mass = at) => { steps.push({ code, title, detail, to }); at = to; };
  const build = (from: Mass | null, headline: string, more: Partial<Prescription> = {}): Prescription => {
    const weight = rack.weight(at);
    const { unit } = weight;
    let before = from === null ? 0 : hundredths(from, unit);
    const reasons: Reason[] = steps.map(({ code, title, detail, to }) => {
      const now = hundredths(to, unit);
      const delta = from === null ? 0 : (now - before) / 100;
      before = now;
      return { code, title, detail, delta };
    });
    return { ...base, weight, amount: { from: from === null ? null : hundredths(from, unit) / 100, to: weight.value, unit }, last: last?.session.day ?? null, headline, reasons, ...more };
  };
  const name = (m: Mass) => say(rack.masses.includes(m) ? rack.weight(m) : toWeight(m, unitOf(m)));
  const unitOf = (m: Mass): Unit => {
    const used = last?.sets.find((r) => r.weight && massOf(r.weight) === m)?.weight?.unit;
    return used ?? rack.weight(rack.fit(m)).unit;
  };
  /** Rounds down to something that exists and says so. */
  const fit = (m: Mass) => {
    const real = rack.fit(m);
    if (real === m) return;
    const own = e.load === 'barbell' ? 'your bar and plates' : 'your dumbbells';
    if (real < m) step('fits-equipment', `Matched to ${own}`, `You cannot make ${name(m)}, so it rounds down to ${name(real)}.`, real);
    else step('fits-equipment', `Matched to ${own}`, `${name(real)} is the lightest you have for this.`, real);
  };
  const find = (start: Mass, headline: string, title: string, detail: string): Prescription => ({
    ...base, sets: FEWEST_SETS, weight: rack.weight(start), finding: true, amount: { from: null, to: null, unit: rack.weight(start).unit },
    last: last?.session.day ?? null, headline, reasons: [{ code: 'first-find', title, detail, delta: 0 }],
  });
  const room = Math.max(0, ctx.most - ctx.sets);
  /** Says how the next weight is earned when it takes more than the top of the range, and sets the sets. */
  const outlook = (past: readonly Judged[], extra: number, done = false): Partial<Prescription> => {
    const g = gate(rack, at, range.high, past);
    const build = `Add reps up to ${g.reps}${extra < room ? ', then a set' : ''}.`;
    if (g.closed === 'heaviest') step('big-jump', `${name(at)} is your heaviest weight`, done ? 'A heavier one would be the next step.' : `${build} A heavier weight would help after that.`);
    else if (g.closed === 'jump') step('big-jump', `Your next weight is ${g.percent} percent heavier`, done ? `A weight in between would help. If this stays easy, try ${name(g.next!)} yourself for fewer reps.` : `That is too big a jump. ${build} A weight in between would help.`);
    else if (g.closed === 'failed') step('big-jump', `${name(g.next!)} was too heavy ${g.fails} times`, 'So the weight stays here until you change it yourself. A smaller step would help.');
    else if (g.fails > 0) step('big-jump', `${name(g.next!)} was too heavy before`, `Reach ${g.reps} reps on every set before you try it again.`);
    else if (g.reps > range.high) step('big-jump', `Your next weight is ${g.percent} percent heavier`, `So you need ${g.reps} reps on every set first.`);
    return { required: g.reps, sets: ctx.sets + extra };
  };

  if (!last) {
    const typed = s.profile.known[id];
    if (typed && typed.value > 0) {
      const m = massOf(typed);
      at = m;
      step('known', `You told us ${say(typed)}`, 'So that is where you start.');
      fit(m);
      const more = outlook([], 0);
      return build(m, 'You start with the weight you know.', more);
    }
    at = rack.lightest;
    if (rack.masses.length === 1) {
      step('first-find', `${name(at)} is the only weight you have for this`, 'So you start with it.');
      const more = outlook([], 0);
      return build(null, 'First time. Start with the weight you have.', more);
    }
    const start = name(at);
    return find(at, 'Today you find your weight.', 'First time for this move', `Start with ${start}, do 8 reps and say how many more you could have done. The weight goes up until it suits you.`);
  }

  const judged = log.map((p) => judge(p, range.low));
  const j = judged[judged.length - 1]!;
  const w = j.weight;
  const past = judged;
  const did = `You did ${list(j.reps)} reps`;
  const away = timeAway(every, today);
  at = w;

  // The tries ran out while the weight was still light: go on looking.
  const tries = last.item.results.filter((r) => r.finding);
  if (!away && last.item.prescription.finding && tries.length >= 5 && tries[tries.length - 1]!.left === 4 && last.sets.every((r) => r.left === 4 && r.done >= range.low)) {
    const next = rack.upWhileFinding(w);
    if (next !== null) return find(next, 'You are still looking for your weight.', `${name(w)} was still light`, `You had 4 or more left every time, so you go on from ${name(next)}.`);
  }

  // Where last time's weight came from, when it was not our suggestion.
  const asked = last.item.prescription;
  if (asked.finding && !last.item.override) step('first-find', 'Found in your first session', `The tries ended at ${name(w)}.`);
  else if (!j.downTo && asked.weight && massOf(asked.weight) !== w) step('your-change', `You chose ${name(w)}`, `We suggested ${say(asked.weight)}. Your weight is the new starting point.`);

  if (away) {
    const cut = lessPercent(w, away.percent, unitOf(w));
    step('time-away', `${away.days} days since you did this`, `After ${away.percent === 10 ? 'two weeks' : 'four weeks'} or more away you restart ${away.percent} percent lighter.`, cut);
    fit(cut);
    const lighter = at < w;
    const more = outlook(past, 0);
    return build(w, lighter ? 'A little lighter after a break.' : 'Same weight after a break.', more);
  }

  if (j.tooHeavy) {
    const down = j.downTo !== null ? rack.fit(j.downTo) : rack.down(w);
    if (down !== null && down < w) {
      if (j.downTo !== null) step('too-heavy', `${name(w)} was too heavy last time`, `You went down during the session, so you start at ${name(down)}.`, down);
      else step('too-heavy', did, `Two or more sets were under ${range.low}, so you go down one step.`, down);
      const more = outlook(past, 0);
      return build(w, 'One step lighter today.', more);
    }
    fit(w);
    step('too-heavy', did, `${name(at)} is your lightest weight. Do two sets of ${range.low} and build up from there.`);
    return build(w, 'Fewer sets, same weight.', { sets: FEWEST_SETS, target: { low: range.low, high: range.low } });
  }

  const g = gate(rack, w, range.high, past.slice(0, -1));
  const topped = reached(last, j, g.reps);
  if (topped && enoughLeft(last) && !g.closed && g.next !== null) {
    const top = (g.reps === range.high ? 'That is the top of your range' : `That is the ${g.reps} you needed`) + ' with 2 or more left';
    step('ready', did, `${top}, so you go up one step.`, g.next);
    const second = rack.up(g.next);
    if (last.sets[last.sets.length - 1]!.left === 4 && second !== null && within(w, second, 10) && failsAt(second, w, past) === 0)
      step('easy', 'The last set felt easy', 'You said 4 or more reps were left, so you go up one more.', second);
    const more = outlook(past, 0);
    return build(w, 'You earned the extra weight.', more);
  }

  // Same weight. When it cannot rise by itself, extra sets are earned one by one.
  fit(w);
  const kept = at === w;
  const earned = (until: number): number => {
    let n = 0;
    for (let i = until; i >= 0 && judged[i]!.weight === w && !judged[i]!.tooHeavy; i--) if (reached(log[i]!, judged[i]!, range.high + 6) && enoughLeft(log[i]!)) n++;
    return g.closed && kept ? Math.min(n, room) : 0;
  };
  const extra = earned(log.length - 1);
  const oneMore = extra > earned(log.length - 2);
  const done = topped && enoughLeft(last) && !!g.closed && !oneMore;
  const reward = !g.closed ? 'the weight goes up' : extra < room ? 'you get one more set' : null;
  let headline = 'Same weight. Try for one more rep.';
  if (oneMore) {
    step('more-sets', did, `Enough reps at this weight, so you do ${plural(ctx.sets + extra, 'set')} now.`);
    headline = 'Same weight, one more set.';
  } else if (done) {
    step('not-yet', did, 'That is all this weight asks for, so everything stays the same.');
    headline = 'Same weight, same reps.';
  } else if (!complete(last)) {
    step('not-yet', `You did ${last.sets.length} of ${plural(asked.sets, 'set')}`, reward ? `Finish every set first, then ${reward}.` : 'Try to finish every set this time.');
    headline = 'Same weight. Try to finish every set.';
  } else if (topped) {
    step('not-yet', `${did}, with ${Math.min(...last.sets.map((r) => r.left ?? 4))} left on the hardest set`, reward ? `When every set leaves 2 or more, ${reward}.` : 'Stay here until every set leaves 2 or more.');
    headline = 'Same weight until it feels easier.';
  } else step('not-yet', did, reward ? `Reach ${g.reps} on every set and ${reward}.` : `Build up to ${g.reps} on every set.`);
  if (!kept) headline = 'Matched to the weights you own.';
  const more = outlook(past, extra, done);
  return build(w, headline, more);
}
