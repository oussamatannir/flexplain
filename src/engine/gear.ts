// What the user can lift with what they own.
import type { Equipment, Exercise, ExerciseId, Unit, Weight } from '../contracts/types.ts';
import { exercise } from '../content/exercises.ts';
import { type Mass, massOf, toWeight } from './amounts.ts';

/** Heavier than anyone here needs; keeps odd plate lists from exploding. */
const MOST: Mass = massOf({ value: 600, unit: 'kg' });
const MOST_SUMS = 20_000;

interface Loaded { weight: Weight; perSide: Weight[] }

/** Fewest plates first, then the heaviest plate on the inside. Lists are heaviest first. */
const easierToLoad = (a: readonly Weight[], b: readonly Weight[]): boolean => {
  if (a.length !== b.length) return a.length < b.length;
  const i = a.findIndex((w, n) => massOf(w) !== massOf(b[n]!));
  return i >= 0 && massOf(a[i]!) > massOf(b[i]!);
};
/** Every weight the bar can have, lightest first, with the easiest plates for each. */
function barWeights(equipment: Equipment): Loaded[] {
  const barbell = equipment.barbell;
  if (!barbell) return [];
  const plates = barbell.plates.filter((p) => p.pairs > 0 && p.weight.value > 0).sort((a, b) => massOf(b.weight) - massOf(a.weight));
  // Totals are shown in the unit printed on the plates. Plates in both units: the unit of the bar.
  const unit: Unit = plates.length > 0 && plates.every((p) => p.weight.unit === plates[0]!.weight.unit) ? plates[0]!.weight.unit : barbell.bar.unit;
  let sums = new Map<Mass, Weight[]>([[massOf(barbell.bar), []]]);
  for (const plate of plates) {
    const next = new Map(sums);
    for (const [mass, used] of sums) {
      for (let n = 1; n <= plate.pairs; n++) {
        const total = mass + 2 * n * massOf(plate.weight);
        if (total > MOST || next.size >= MOST_SUMS) break;
        const known = next.get(total);
        const side = [...used, ...Array.from({ length: n }, () => ({ ...plate.weight }))];
        if (!known || easierToLoad(side, known)) next.set(total, side);
      }
    }
    sums = next;
  }
  // Rounded to hundredths; two sums that look the same on paper count as one.
  const shown = new Map<number, Loaded>();
  for (const [mass, perSide] of [...sums].sort((a, b) => a[0] - b[0])) {
    const weight = toWeight(mass, unit);
    const same = shown.get(weight.value);
    if (!same || easierToLoad(perSide, same.perSide)) shown.set(weight.value, { weight, perSide });
  }
  return [...shown.values()];
}

function dumbbells(equipment: Equipment, needPair: boolean): Weight[] {
  const owned = new Map<Mass, { weight: Weight; count: number }>();
  for (const d of equipment.dumbbells) {
    const mass = massOf(d.weight);
    if (mass <= 0) continue;
    const same = owned.get(mass);
    if (same) same.count += d.count;
    else owned.set(mass, { weight: toWeight(mass, d.weight.unit), count: d.count });
  }
  return [...owned].sort((a, b) => a[0] - b[0]).filter(([, d]) => d.count >= (needPair ? 2 : 1)).map(([, d]) => d.weight);
}

export function weightsFor(id: ExerciseId, equipment: Equipment): Weight[] {
  const { load } = exercise(id);
  if (load === 'barbell') return barWeights(equipment).map((w) => w.weight);
  if (load === 'dumbbell' || load === 'dumbbells') return dumbbells(equipment, load === 'dumbbells');
  return [];
}

export function platesFor(weight: Weight, equipment: Equipment): Weight[] | null {
  for (const w of barWeights(equipment)) if (toWeight(massOf(weight), w.weight.unit).value === w.weight.value) return w.perSide;
  return null;
}

export const isLoaded = (e: Exercise): boolean => e.load === 'barbell' || e.load === 'dumbbell' || e.load === 'dumbbells';

export function canDo(id: ExerciseId, equipment: Equipment): boolean {
  const e = exercise(id);
  if (e.bench === 'flat' && equipment.bench === 'none') return false;
  if (e.bench === 'incline' && equipment.bench !== 'adjustable') return false;
  if (e.load === 'bar') return equipment.pullUpBar;
  if (e.load === 'barbell') return equipment.barbell !== null;
  return !isLoaded(e) || dumbbells(equipment, e.load === 'dumbbells').length > 0;
}

/** The weights for one exercise, with the steps between them. */
export class Rack {
  readonly id: ExerciseId;
  readonly weights: Weight[];
  readonly masses: Mass[];
  private readonly step: Mass;
  constructor(id: ExerciseId, equipment: Equipment) {
    this.id = id;
    this.weights = weightsFor(id, equipment);
    this.masses = this.weights.map(massOf);
    const unit = this.weights[0]?.unit ?? 'kg';
    // At least 2.5 kg or 5 lb on a bar. Dumbbells: the next one, unless it is the same weight in another unit.
    this.step = exercise(id).load === 'barbell' ? massOf(unit === 'kg' ? { value: 2.5, unit } : { value: 5, unit }) : massOf({ value: 0.25, unit: 'kg' });
  }
  get lightest(): Mass { return this.masses[0]!; }
  get heaviest(): Mass { return this.masses[this.masses.length - 1]!; }
  /** The nearest weight at least one step heavier; the heaviest one if only a smaller step is left; null at the top. */
  up(m: Mass, atLeast = this.step): Mass | null {
    return this.masses.find((x) => x >= m + atLeast) ?? (this.heaviest > m ? this.heaviest : null);
  }
  down(m: Mass): Mass | null {
    return this.masses.findLast((x) => x <= m - this.step) ?? (this.lightest < m ? this.lightest : null);
  }
  /** The heaviest weight that is not heavier than m; the lightest one if all are. */
  fit(m: Mass): Mass { return this.masses.findLast((x) => x <= m) ?? this.lightest; }
  weight(m: Mass): Weight { return this.weights[this.masses.indexOf(m)]!; }
  /** The next try while a first weight is being found: one dumbbell, or 5 kg on a bar, 10 kg for back squat and deadlift. */
  upWhileFinding(m: Mass): Mass | null {
    if (exercise(this.id).load !== 'barbell') return this.up(m);
    const { unit } = this.weights[0]!;
    const big = this.id === 'back-squat' || this.id === 'deadlift';
    return this.up(m, massOf({ value: (unit === 'kg' ? 5 : 10) * (big ? 2 : 1), unit }));
  }
}
