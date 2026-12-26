import { useState } from 'react';
import { exercise, EXERCISES, MUSCLE_NAMES } from '../../content/exercises.ts';
import { LINE_COLOURS } from '../../contracts/body3d.ts';
import type { Exercise, ExerciseId, Slot, Snapshot } from '../../contracts/types.ts';
import { Icon, Reasons, Title, useNow, useWide } from '../bits.tsx';
import { asset, HOWTO, PHOTOS } from '../content.ts';
import { engine } from '../deps.ts';
import { ago, lowerFirst, nameList, num, plural } from '../format.ts';
import { lineOf, SLOT_NAMES, SLOTS } from '../lines.ts';
import { href } from '../router.ts';
import { tintOf, useReadyMoves, useScene } from '../stage.tsx';

const NEEDS: Record<Exercise['load'], string> = { none: 'No equipment', bar: 'Pull-up bar', dumbbell: 'One dumbbell', dumbbells: 'Two dumbbells', barbell: 'Barbell' };
const BENCH: Record<Exercise['bench'], string> = { none: '', flat: 'bench', incline: 'adjustable bench' };
const FILTERS = [{ value: 'all', text: 'All' }, { value: 'none', text: 'No equipment' }, { value: 'dumbbell', text: 'Dumbbells' }, { value: 'barbell', text: 'Barbell' }, { value: 'bar', text: 'Pull-up bar' }] as const;
type Filter = (typeof FILTERS)[number]['value'];

export function Exercises() {
  const wide = useWide();
  const ready = useReadyMoves();
  const [filter, setFilter] = useState<Filter>('all');
  const [near, setNear] = useState<ExerciseId>('goblet-squat');
  const known = EXERCISES.filter((e) => !ready?.length || ready.includes(e.id));
  const fits = (e: Exercise, f: Filter) => f === 'all' || e.load === f || (f === 'dumbbell' && e.load === 'dumbbells');
  const shown = known.filter((e) => fits(e, filter));
  const current = shown.some((e) => e.id === near) ? near : (shown[0]?.id ?? 'squat');
  useScene({ play: current, tint: tintOf(current), line: exercise(current).slot, view: { across: wide ? 0.82 : 0.5, zoom: 0.92 } });
  const group = (slot: Slot) => shown.filter((e) => e.slot === slot);
  return (
    <main className="index">
      <Title>{plural(shown.length, 'exercise')}, shown on the body.</Title>
      <div className="filter" role="group" aria-label="Show">
        {FILTERS.filter((f) => known.some((e) => fits(e, f.value))).map((f) => <button key={f.value} className="chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>{f.text}</button>)}
      </div>
      <div className="groups">
        {SLOTS.filter((s) => group(s).length).map((slot) => (
          <section key={slot} style={{ ['--line' as string]: LINE_COLOURS[slot] }}>
            <h2>{SLOT_NAMES[slot]}</h2>
            <ul>{group(slot).map((e) => (
              <li key={e.id}><a href={href(`exercises/${e.id}`)} data-near={e.id === current || undefined} onPointerEnter={(x) => { if (x.pointerType === 'mouse') setNear(e.id); }} onFocus={() => setNear(e.id)}>{e.name}</a></li>
            ))}</ul>
          </section>
        ))}
      </div>
    </main>
  );
}

export function ExerciseDetail({ id, snap }: { id: ExerciseId; snap: Snapshot | null }) {
  const wide = useWide();
  const now = useNow();
  const e = exercise(id);
  const ready = useReadyMoves();
  const offer = (o: ExerciseId | undefined) => (o && (!ready?.length || ready.includes(o)) ? o : null);
  const easier = offer(e.easier);
  const harder = offer(e.harder);
  const h = HOWTO[id];
  const photo = PHOTOS[id];
  const today = engine.dayOf(now);
  const [tab, setTab] = useState<'how' | 'why'>('how');
  useScene({ play: id, tint: tintOf(id), line: e.slot, view: { across: wide ? 0.55 : 0.5, zoom: 0.96 } });
  const past = snap ? engine.history(snap, id).slice(-3).reverse() : [];
  const p = snap && past.length ? engine.prescribe(snap, id, now) : null;
  return (
    <>
      <main className="side detail" style={{ ['--line' as string]: lineOf(id) }}>
        <a className="link up" href={href('exercises')}><Icon name="back" size={18} />All exercises</a>
        <Title>{e.name}</Title>
        <p className="meta">{[SLOT_NAMES[e.slot], NEEDS[e.load], BENCH[e.bench]].filter(Boolean).map((x, i) => (i ? lowerFirst(x) : x)).join(', ')}</p>
        <div className="scroll">
          <ol className="steps">{h.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <h2 className="sub">Common mistakes</h2>
          <ul className="mistakes">{h.mistakes.map((m) => { const [what, ...fix] = m.split(': '); return <li key={m}>{fix.length ? <><b>{what}.</b> {fix.join(': ').replace(/^./, (c) => c.toUpperCase())}</> : m}</li>; })}</ul>
          <p className="hint">Feel it here: {lowerFirst(h.feel)}</p>
        </div>
      </main>
      <aside className="panel facts">
        {p && (
          <div className="tabs" role="group" aria-label="Show">
            <button aria-pressed={tab === 'how'} onClick={() => setTab('how')}>Muscles</button>
            <button aria-pressed={tab === 'why'} onClick={() => setTab('why')}>Your numbers</button>
          </div>
        )}
        {tab === 'how' || !p ? (
          <>
            {photo && <img className="photo" src={asset(photo.src)} width={photo.width} height={photo.height} alt={photo.alt} />}
            <h3 data-load="main">Main muscles</h3>
            <p>{nameList(e.main.map((m) => MUSCLE_NAMES[m]))}</p>
            <h3 data-load="help">Also working</h3>
            <p>{nameList(e.help.map((m) => MUSCLE_NAMES[m]))}</p>
            {(easier || harder) && <p className="row">{easier && <a className="link" href={href(`exercises/${easier}`)}>Easier: {lowerFirst(exercise(easier).name)}</a>}{harder && <a className="link" href={href(`exercises/${harder}`)}>Harder: {lowerFirst(exercise(harder).name)}</a>}</p>}
          </>
        ) : (
          <>
            <Reasons p={p} today={today} />
            <h3>Before</h3>
            <ul className="mini">{past.map((x) => <li key={x.day} style={{ ['--line' as string]: lineOf(id) }}>{x.weight ? `${num(x.weight.value)} ${x.weight.unit}: ` : ''}{x.results.map((r) => r.done).join(', ')}<small>{ago(x.day, today)}</small></li>)}</ul>
          </>
        )}
      </aside>
    </>
  );
}
