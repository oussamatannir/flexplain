import { useCallback, useMemo, useState } from 'react';
import { exercise, EXERCISES, MUSCLE_NAMES } from '../../content/exercises.ts';
import type { LoadWord, MuscleId, Snapshot } from '../../contracts/types.ts';
import { Icon, Title, useNow, useWide } from '../bits.tsx';
import { engine } from '../deps.ts';
import { ago, dateOf, longDate, nameList, plural } from '../format.ts';
import { lineOf } from '../lines.ts';
import { go, href } from '../router.ts';
import { facing, useReadyMoves, useScene } from '../stage.tsx';

const HOUR = 36e5;
const WORDS: LoadWord[] = ['trained hard', 'trained lightly', 'rested'];
const SHOWN: Record<LoadWord, string> = { 'trained hard': 'Trained hard', 'trained lightly': 'Trained lightly', rested: 'Rested' };
const MUSCLES = Object.keys(MUSCLE_NAMES) as MuscleId[];

export function Body({ snap, picked }: { snap: Snapshot; picked: string | undefined }) {
  const wide = useWide();
  const now = useNow();
  const ready = useReadyMoves();
  const known = EXERCISES.filter((e) => !ready?.length || ready.includes(e.id));
  const sessions = snap.sessions.filter((s) => s.status !== 'planned' && s.items.some((i) => i.results.length));
  const first = sessions[0] ? dateOf(sessions[0].day).getTime() - 12 * HOUR : now - 7 * 24 * HOUR;
  const span = Math.max(24, Math.min(56 * 24, Math.ceil((now - first) / HOUR)));
  const [back, setBack] = useState(0);
  const at = now - back * HOUR;
  const loads = useMemo(() => engine.muscles(snap, at), [snap, at]);
  const [side, setSide] = useState<'front' | 'back'>('front');
  const muscle = MUSCLES.includes(picked as MuscleId) ? (picked as MuscleId) : null;
  // The same colour scale on every day: six recent sets are the strongest colour.
  const tint = Object.fromEntries(MUSCLES.map((m) => [m, Math.min(1, Math.round((loads[m].value / 6) * 50) / 50)])) as Record<MuscleId, number>;
  const pick = useCallback((m: MuscleId | null) => go(m ? `body/${m}` : 'body', true), []);
  useScene({ play: null, tint, view: { across: 0.5, turn: muscle ? facing(muscle) : side === 'front' ? 0 : 180, zoom: 0.98 }, pick, label: muscle });
  const hard = MUSCLES.filter((m) => loads[m].word === 'trained hard').sort((a, b) => loads[b].value - loads[a].value);
  const day = engine.dayOf(at);
  const today = engine.dayOf(now);
  const chosen = muscle && loads[muscle];
  return (
    <>
      <main className="side body-side">
        <Title>{!sessions.length ? 'Your training will show up here.' : hard.length ? `${nameList(hard.slice(0, 2).map((m) => MUSCLE_NAMES[m]))} worked hardest.` : 'No muscle worked hard lately.'}</Title>
        <p className="meta">{back ? `As it was ${ago(day, today)}, ${longDate(day)}.` : sessions.length ? 'Recent training, fading by half every 48 hours.' : 'After a workout, the muscles you trained take on colour.'}</p>
        <div className="muscle-list">
          {WORDS.map((w) => {
            const here = MUSCLES.filter((m) => loads[m].word === w).sort((a, b) => loads[b].value - loads[a].value);
            return here.length > 0 && (
              <section key={w} data-word={w}>
                <h2>{SHOWN[w]}</h2>
                <ul>{here.map((m) => <li key={m}><button aria-pressed={m === muscle} onClick={() => pick(m === muscle ? null : m)}>{MUSCLE_NAMES[m]}</button></li>)}</ul>
              </section>
            );
          })}
        </div>
      </main>
      {chosen && (
        <aside className="panel muscle" aria-live="polite">
          <button className="icon-btn shut" onClick={() => pick(null)} aria-label="Close"><Icon name="close" /></button>
          <h2>{MUSCLE_NAMES[muscle]}</h2>
          <p className="was">{SHOWN[chosen.word]}</p>
          {chosen.lastSets.length > 0 && <><h3>Last sets</h3>
            <ul className="mini">{chosen.lastSets.slice(0, 4).map((l, i) => <li key={i} style={{ ['--line' as string]: lineOf(l.exerciseId) }}>{exercise(l.exerciseId).name}<small>{plural(l.sets, 'set')}, {ago(l.day, day)}</small></li>)}</ul></>}
          <h3>Exercises that train it</h3>
          <ul className="mini links">{known.filter((e) => e.main.includes(muscle)).concat(known.filter((e) => e.help.includes(muscle))).slice(0, wide ? 5 : 8).map((e) => (
            <li key={e.id} style={{ ['--line' as string]: lineOf(e.id) }}><a href={href(`exercises/${e.id}`)}>{e.name}</a>{!e.main.includes(muscle) && <small>helps</small>}</li>
          ))}</ul>
        </aside>
      )}
      <div className="time-line">
        <button className="btn slim" onClick={() => { if (muscle) pick(null); setSide(side === 'front' ? 'back' : 'front'); }}><Icon name="turn" size={18} />{side === 'front' ? 'See the back' : 'See the front'}</button>
        <div className="time">
          <div className="time-marks" aria-hidden="true">
            {sessions.map((s) => {
              const x = 1 - (now - (s.finishedAt ?? dateOf(s.day).getTime())) / HOUR / span;
              return x >= 0 && x <= 1 && <i key={s.id} style={{ left: `${x * 100}%` }} />;
            })}
          </div>
          <input type="range" min={0} max={span} step={6} value={span - back} aria-label="Go back in time" aria-valuetext={back ? longDate(day) : 'now'} onChange={(e) => { const v = span - Number(e.target.value); setBack(v < 6 ? 0 : v); }} />
          <div className="time-ends" aria-hidden="true"><span>{back && !wide ? '' : ago(engine.dayOf(now - span * HOUR), today)}</span><b>{back ? longDate(day) : ''}</b><span>now</span></div>
        </div>
      </div>
    </>
  );
}
