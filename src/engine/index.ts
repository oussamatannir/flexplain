// The training rules. Pure functions: the same input always gives the same output, and the input is never changed.
import type { Engine } from '../contracts/engine.ts';
import { DEFAULT_SETTINGS } from '../contracts/store.ts';
import type { Equipment, Instant, Profile, Snapshot } from '../contracts/types.ts';
import { dayOf } from './days.ts';
import { example } from './example.ts';
import { platesFor, weightsFor } from './gear.ts';
import { minutesOf } from './goals.ts';
import { makePlan } from './plan.ts';
import { prescribeOn } from './prescribe.ts';
import { rebuild } from './rebuild.ts';
import { history, muscles, summary, weeks } from './review.ts';
import { dueToday, finish, moveSession, tidy, upcoming } from './schedule.ts';
import { nextSet } from './sets.ts';

const newSnapshot = (profile: Profile, equipment: Equipment, now: Instant): Snapshot => ({
  profile, equipment, plan: makePlan(profile, equipment, now), sessions: [], moved: {}, carry: [], settings: { ...DEFAULT_SETTINGS },
});

export const engine: Engine = {
  makePlan, newSnapshot, upcoming, dueToday, tidy, finish, weightsFor, platesFor, nextSet, minutesOf, rebuild, summary, moveSession,
  weeks, muscles, history, dayOf, example,
  prescribe: (s, id, now) => prescribeOn(s, id, dayOf(now)),
};
