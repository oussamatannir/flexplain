// What the user owns. Used in setup, in "What changed today?" and in the settings.
import { useState } from 'react';
import { Choice, Icon, Stepper, Switch } from './bits.tsx';
import { list, num, plural } from './format.ts';
import type { Equipment, Unit, Weight } from '../contracts/types.ts';

const COMMON: Record<Unit, { all: number[]; plates: number[]; bar: number; sets: { text: string; weights: number[] }[] }> = {
  kg: {
    all: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32], plates: [1.25, 2.5, 5, 10, 15, 20], bar: 20,
    sets: [{ text: '2 to 10', weights: [2, 4, 6, 8, 10] }, { text: '4 to 20', weights: [4, 6, 8, 10, 12, 14, 16, 18, 20] }, { text: '2 to 32', weights: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32] }],
  },
  lb: {
    all: [5, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70], plates: [2.5, 5, 10, 25, 35, 45], bar: 45,
    sets: [{ text: '5 to 25', weights: [5, 10, 15, 20, 25] }, { text: '10 to 50', weights: [10, 15, 20, 25, 30, 35, 40, 45, 50] }, { text: '5 to 70', weights: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70] }],
  },
};
export const NOTHING: Equipment = { dumbbells: [], barbell: null, bench: 'none', pullUpBar: false };
const commonBar = (unit: Unit): NonNullable<Equipment['barbell']> => ({
  bar: { value: COMMON[unit].bar, unit }, plates: COMMON[unit].plates.map((value) => ({ weight: { value, unit }, pairs: 1 })),
});
const same = (a: Weight, b: Weight) => a.value === b.value && a.unit === b.unit;
const kilos = (w: Weight) => (w.unit === 'kg' ? w.value : w.value * 0.45359237);
const byWeight = (a: { weight: Weight }, b: { weight: Weight }) => kilos(a.weight) - kilos(b.weight);
/** Reads "12,5" and "12.5". Null when it is not a sensible weight. */
export const readNumber = (text: string, max = 400): number | null => {
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= max ? Math.round(n * 100) / 100 : null;
};
export const equipmentText = (e: Equipment) => {
  const parts = [
    e.dumbbells.length ? plural(e.dumbbells.length, 'dumbbell weight') : '', e.barbell ? 'a barbell' : '',
    e.bench === 'flat' ? 'a flat bench' : e.bench === 'adjustable' ? 'an adjustable bench' : '', e.pullUpBar ? 'a pull-up bar' : '',
  ].filter(Boolean);
  return parts.length ? list(parts) : 'no equipment';
};

export function EquipmentEditor({ value, unit, onChange }: { value: Equipment; unit: Unit; onChange: (e: Equipment) => void }) {
  const common = COMMON[unit];
  const [own, setOwn] = useState('');
  const [bad, setBad] = useState(false);
  const [dumbbellsOn, setDumbbellsOn] = useState(value.dumbbells.length > 0);
  const setDumbbells = (dumbbells: Equipment['dumbbells']) => onChange({ ...value, dumbbells: [...dumbbells].sort(byWeight) });
  const toggle = (w: Weight) => setDumbbells(value.dumbbells.some((d) => same(d.weight, w))
    ? value.dumbbells.filter((d) => !same(d.weight, w)) : [...value.dumbbells, { weight: w, count: 2 }]);
  const add = () => {
    const n = readNumber(own);
    setBad(n === null);
    if (n === null) return;
    const w = { value: n, unit };
    if (!value.dumbbells.some((d) => same(d.weight, w))) setDumbbells([...value.dumbbells, { weight: w, count: 2 }]);
    setOwn('');
  };
  const extra = value.dumbbells.map((d) => d.weight).filter((w) => w.unit !== unit || !common.all.includes(w.value));
  return (
    <div className="gear">
      <div className="gear-block">
        <Switch label="Dumbbells" note={value.dumbbells.length ? `${plural(value.dumbbells.length, 'weight')} chosen` : 'Pick every weight you own'} on={dumbbellsOn}
          onChange={(on) => { setDumbbellsOn(on); setDumbbells(on ? common.sets[1]!.weights.map((v) => ({ weight: { value: v, unit }, count: 2 })) : []); }} />
        {dumbbellsOn && (
          <div className="gear-more">
            <div className="chips" role="group" aria-label={`Dumbbell weights you own, in ${unit}`}>
              {[...common.all.map((v): Weight => ({ value: v, unit })), ...extra].map((w) => (
                <button type="button" key={`${w.value}${w.unit}`} className="chip" aria-pressed={value.dumbbells.some((d) => same(d.weight, w))} onClick={() => toggle(w)}>
                  {num(w.value)}{w.unit === unit ? '' : ` ${w.unit}`}
                </button>
              ))}
              <span className="add-own">
                <input inputMode="decimal" value={own} size={5} aria-label={`Another dumbbell weight in ${unit}`} placeholder="Other" aria-invalid={bad || undefined}
                  onChange={(e) => { setOwn(e.target.value); setBad(false); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
                <button type="button" className="chip" aria-label="Add this weight" onClick={add}><Icon name="plus" size={18} /></button>
              </span>
            </div>
            {bad && <p className="error" role="alert">Type a weight above 0 and up to 400, such as 12.5.</p>}
            <p className="quick">Common sets in {unit}: {common.sets.map((s) => <button type="button" className="link" key={s.text} onClick={() => setDumbbells(s.weights.map((v) => ({ weight: { value: v, unit }, count: 2 })))}>{s.text}</button>)}</p>
            {value.dumbbells.length > 0 && (
              <details>
                <summary>I only have one of some weights</summary>
                <div className="chips" role="group" aria-label="Weights you own only one of">
                  {value.dumbbells.map((d) => (
                    <button type="button" key={`${d.weight.value}${d.weight.unit}`} className="chip" aria-pressed={d.count === 1}
                      onClick={() => setDumbbells(value.dumbbells.map((o) => (o === d ? { ...o, count: o.count === 1 ? 2 : 1 } : o)))}>
                      {num(d.weight.value)} {d.count === 1 ? 'single' : 'pair'}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </div>
      <div className="gear-block">
        <Switch label="Barbell" note={value.barbell ? `Bar ${num(value.barbell.bar.value)} ${value.barbell.bar.unit}, ${plural(value.barbell.plates.reduce((n, p) => n + p.pairs, 0), 'pair')} of plates` : 'With plates for each side'}
          on={value.barbell !== null} onChange={(on) => onChange({ ...value, barbell: on ? commonBar(unit) : null })} />
        {value.barbell && <Bar barbell={value.barbell} onChange={(barbell) => onChange({ ...value, barbell })} />}
      </div>
      <div className="gear-block">
        <Choice label="Bench" value={value.bench} onChange={(bench) => onChange({ ...value, bench })}
          options={[{ value: 'none', text: 'None' }, { value: 'flat', text: 'Flat' }, { value: 'adjustable', text: 'Adjustable' }]} />
      </div>
      <div className="gear-block"><Switch label="Pull-up bar" on={value.pullUpBar} onChange={(pullUpBar) => onChange({ ...value, pullUpBar })} /></div>
    </div>
  );
}

function Bar({ barbell, onChange }: { barbell: NonNullable<Equipment['barbell']>; onChange: (b: NonNullable<Equipment['barbell']>) => void }) {
  const [text, setText] = useState(num(barbell.bar.value));
  const bad = readNumber(text, 60) === null;
  return (
    <div className="gear-more">
      <label className="field">The bar alone weighs
        <span><input inputMode="decimal" size={5} value={text} aria-invalid={bad || undefined}
          onChange={(e) => { setText(e.target.value); const n = readNumber(e.target.value, 60); if (n !== null) onChange({ ...barbell, bar: { value: n, unit: barbell.bar.unit } }); }} /> {barbell.bar.unit}</span>
      </label>
      {bad && <p className="error" role="alert">Type the weight of the bar, up to 60.</p>}
      <p className="hint">Pairs of plates you own</p>
      <ul className="plate-list">
        {barbell.plates.map((p) => (
          <li key={`${p.weight.value}${p.weight.unit}`}>
            <b>{num(p.weight.value)} {p.weight.unit}</b>
            <Stepper label={`pairs of ${num(p.weight.value)} ${p.weight.unit} plates`} value={p.pairs} min={0} max={8}
              onChange={(pairs) => onChange({ ...barbell, plates: barbell.plates.map((o) => (o === p ? { ...o, pairs } : o)) })} />
          </li>
        ))}
      </ul>
    </div>
  );
}
