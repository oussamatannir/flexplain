// Looking back: summary, weeks, muscles, history.
import type { Day, ExerciseId, FinishSummary, Instant, MuscleId, MuscleLoad, Session, SetResult, Snapshot, Weight, WeekWork } from '../contracts/types.ts';
import { exercise, MUSCLE_NAMES } from '../content/exercises.ts';
import { hundredths, massOf } from './amounts.ts';
import { addDays, dayOf, daysBetween, weekStart } from './days.ts';
import { minutesOf } from './goals.ts';
import { begun, performances, volume } from './log.ts';
import { prescribeOn } from './prescribe.ts';
import { upcomingOn } from './schedule.ts';

const MINUTE = 60_000;
/** Time spent training. A pause of more than ten minutes counts as ten, so a workout left open overnight is not 600 minutes. */
function minutesSpent(q: Session, now: Instant): number {
  const times = q.items.flatMap((it) => it.results.map((r) => r.at)).sort((a, b) => a - b);
  if (q.startedAt === null || times.length === 0) return minutesOf(q.items);
  const points = [q.startedAt, ...times, q.finishedAt ?? now];
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += Math.min(10 * MINUTE, Math.max(0, points[i]! - points[i - 1]!));
  return Math.max(1, Math.round(sum / MINUTE));
}

export function summary(s: Snapshot, session: Session, now: Instant): FinishSummary {
  const sessions = s.sessions.some((q) => q.id === session.id) ? s.sessions.map((q) => (q.id === session.id ? session : q)) : [...s.sessions, session];
  const after: Snapshot = { ...s, sessions: sessions.map((q) => (q.id === session.id ? { ...q, status: 'done' } : q)) };
  let sets = 0;
  let lifted = 0;
  const next: FinishSummary['next'] = [];
  for (const it of session.items) {
    const done = volume(it);
    if (done.length === 0) continue;
    const e = exercise(it.prescription.exerciseId);
    sets += done.length;
    for (const r of done) if (r.weight) lifted += massOf(r.weight) * r.done * (e.load === 'dumbbells' ? 2 : 1) * (e.perSide ? 2 : 1);
    next.push({ exerciseId: e.id, prescription: prescribeOn(after, e.id, dayOf(now)) });
  }
  return { minutes: minutesSpent(session, now), sets, lifted: Math.round(hundredths(lifted, s.profile.unit) / 100), next };
}

const setsIn = (q: Session): number => q.items.reduce((n, it) => n + volume(it).length, 0);
export function weeks(s: Snapshot, now: Instant, past: number): WeekWork[] {
  const today = dayOf(now);
  const thisWeek = weekStart(today);
  const done = new Map<Day, number>();
  for (const q of begun(s)) { const w = weekStart(q.day); done.set(w, (done.get(w) ?? 0) + setsIn(q)); }
  const ahead = upcomingOn(s, today, s.profile.daysPerWeek * 4 + 2);
  const planned = new Map<Day, number>();
  for (const q of ahead) { const w = weekStart(q.day); planned.set(w, (planned.get(w) ?? 0) + q.items.reduce((n, it) => n + it.prescription.sets, 0)); }
  const plan = s.plan.templates.reduce((n, t) => n + t.exercises.reduce((m, x) => m + x.sets, 0), 0);
  const usual = planned.get(addDays(thisWeek, 7)) ?? plan;
  const first = begun(s).reduce<Day | null>((a, q) => (a === null || q.day < a ? q.day : a), null);
  const work = (w: Day): number => (done.get(w) ?? 0) + (w >= thisWeek ? planned.get(w) ?? 0 : 0);
  const result: WeekWork[] = [];
  for (let n = -Math.max(0, Math.floor(past)); n <= 3; n++) {
    const start = addDays(thisWeek, n * 7);
    const before = [28, 21, 14, 7].map((d) => work(addDays(start, -d)));
    const isNew = first === null || daysBetween(weekStart(first), start) < 28;
    const idle = before[2] === 0 && before[3] === 0;
    // Average of four weeks, 80 to 120 percent, in whole sets.
    const sum = isNew || idle ? usual * 4 : before.reduce((a, b) => a + b, 0);
    result.push({
      start, kind: n < 0 ? 'past' : n === 0 ? 'current' : 'ahead', sets: n > 0 ? planned.get(start) ?? 0 : done.get(start) ?? 0,
      band: { low: Math.floor(sum / 5), high: Math.ceil((sum * 3) / 10) },
    });
  }
  return result;
}

const HALF_LIFE = 48 * 3_600_000;
const SHOWN = 6;
export function muscles(s: Snapshot, at: Instant): Record<MuscleId, MuscleLoad> {
  const all = Object.fromEntries((Object.keys(MUSCLE_NAMES) as MuscleId[]).map((m) => [m, { value: 0, word: 'rested', lastSets: [] }])) as unknown as Record<MuscleId, MuscleLoad>;
  for (const q of begun(s)) for (const it of q.items) {
    const e = exercise(it.prescription.exerciseId);
    const sets = volume(it).filter((r) => r.at <= at);
    if (sets.length === 0) continue;
    const load = sets.reduce((n, r) => n + 0.5 ** ((at - r.at) / HALF_LIFE), 0);
    for (const [list, share] of [[e.main, 1], [e.help, 0.5]] as const) for (const m of list) {
      all[m].value += load * share;
      all[m].lastSets.unshift({ exerciseId: e.id, day: q.day, sets: sets.length });
    }
  }
  for (const m of Object.values(all)) {
    m.value = Math.round(m.value * 1000) / 1000;
    m.word = m.value >= 3 ? 'trained hard' : m.value >= 1 ? 'trained lightly' : 'rested';
    m.lastSets = m.lastSets.slice(0, SHOWN);
  }
  return all;
}

export function history(s: Snapshot, id: ExerciseId): { day: Day; weight: Weight | null; results: SetResult[] }[] {
  const days: { day: Day; weight: Weight | null; results: SetResult[] }[] = [];
  for (const p of performances(s, id)) {
    if (p.session.status !== 'done') continue;
    const last = days[days.length - 1];
    const row = last?.day === p.session.day ? last : { day: p.session.day, weight: null, results: [] };
    if (row !== last) days.push(row);
    row.results.push(...p.sets);
    for (const r of p.sets) if (r.weight && (!row.weight || massOf(r.weight) > massOf(row.weight))) row.weight = r.weight;
  }
  return days;
}
