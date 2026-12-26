import { useState } from 'react';
import { exercise } from '../../content/exercises.ts';
import type { ExerciseId, Session, SessionItem, Snapshot } from '../../contracts/types.ts';
import { Reasons, Title, useNow, useTight, useWide, WeightPicker } from '../bits.tsx';
import { engine } from '../deps.ts';
import { dose, headlineValue, list, longDate, plural, shortName, upperFirst, weekday, weight, when } from '../format.ts';
import { lineOf } from '../lines.ts';
import { go, href } from '../router.ts';
import { activeSession, overridePlanned, start, undoRebuild } from '../session.ts';
import { platesOn, tintOf, useScene } from '../stage.tsx';
import { change, forgetTrain, say } from '../state.ts';

/** One sentence for the whole session, read from what the engine decided. */
function sentence(items: SessionItem[], first: boolean): string {
  const moved = (sign: 1 | -1) => items.filter(({ prescription: { amount: a }, override }) => !override && a.from !== null && a.to !== null && Math.sign(a.to - a.from) === sign).map((i) => shortName(i.prescription.exerciseId));
  const up = moved(1);
  const down = moved(-1);
  if (first) return items.some((i) => i.prescription.finding) ? 'Your first workout finds your weights.' : 'Your first workout is here.';
  if (up.length === 1 || up.length === 2) return `${upperFirst(list(up))} ${up.length === 1 ? 'goes' : 'go'} up today.`;
  if (up.length) return `${up.length} of your ${items.length} exercises go up today.`;
  if (down.length) return 'A little lighter today.';
  return 'Same weights today. Try for one more rep.';
}

export function Today({ snap, picked }: { snap: Snapshot; picked: string | undefined }) {
  const wide = useWide();
  const tight = useTight();
  const now = useNow();
  const today = engine.dayOf(now);
  const active = activeSession(snap);
  const due = engine.dueToday(snap, now);
  const session: Session | undefined = active ?? due ?? engine.upcoming(snap, now, 1)[0];
  const [editing, setEditing] = useState(false);
  const items = session?.items ?? [];
  const chosen = items.find((i) => i.prescription.exerciseId === picked) ?? (wide ? items[0] : undefined);
  const id = chosen?.prescription.exerciseId ?? items[0]?.prescription.exerciseId ?? 'squat';
  const shownWeight = items.find((i) => i.prescription.exerciseId === id);
  useScene({ play: id, plates: platesOn(id, shownWeight?.override ?? shownWeight?.prescription.weight, snap.equipment), tint: tintOf(id), line: exercise(id).slot, view: { across: tight ? 0.6 : wide ? 0.55 : 0.5, zoom: tight ? 0.8 : 0.96 } });
  if (!session) return <main className="side"><Title>Nothing is planned.</Title><div className="act"><a className="btn go" href={href('setup')}>Build a plan</a></div></main>;

  const resting = !active && !due;
  const doneToday = snap.sessions.some((s) => s.status === 'done' && s.day === today);
  const first = !snap.sessions.some((s) => s.status === 'done');
  const pick = (e: ExerciseId) => { setEditing(false); go(chosen?.prescription.exerciseId === e && !wide ? 'today' : `today/${e}`, true); };
  const begin = async () => {
    if (!active) { forgetTrain(); await change(start(session, Date.now())); }
    go('train');
  };
  const undo = async () => { await change(undoRebuild(session, Date.now())); say('Back to the workout as planned.'); };
  const why = chosen && (
    <Why key={chosen.prescription.exerciseId} item={chosen} snap={snap} today={today} editing={editing} setEditing={setEditing} canEdit={!active && !resting}
      onWeight={(w) => { void change(overridePlanned(session, chosen.prescription.exerciseId, w, Date.now())); setEditing(false); say(w ? `${exercise(chosen.prescription.exerciseId).name} set to ${weight(w)}.` : 'Back to the suggested weight.'); }} />
  );
  const heading = active ? 'You are in the middle of a workout.' : doneToday ? 'Done for today.' : resting ? 'Rest today.' : sentence(items, first);
  const meta = resting ? `Next: ${session.name}, ${when(session.day, today)}` : `${session.name}. ${plural(items.length, 'exercise')}, about ${engine.minutesOf(items)} minutes`;
  return (
    <>
      <main className="side today">
        <Title>{heading}</Title>
        <p className="meta">{meta}{session.before && !active && <> <span className="changed">Changed for today.</span> <button className="link" onClick={undo}>Undo</button></>}</p>
        {resting && !doneToday && <p className="lead">Your plan keeps a day free between sessions that train the same muscles. The next one is on {weekday(session.day)}.</p>}
        <ol className="lifts">
          {items.map((i) => {
            const e = i.prescription.exerciseId;
            const v = headlineValue(i);
            const open = chosen?.prescription.exerciseId === e;
            return (
              <li key={e} style={{ ['--line' as string]: lineOf(e) }}>
                <button className="lift" aria-expanded={open} aria-controls="why" onClick={() => pick(e)}>
                  <span><b>{exercise(e).name}</b><small>{i.override ? `${dose(i.prescription)}, your weight` : dose(i.prescription)}</small></span>
                  <span className="kg">{v.n}<i>{v.unit}</i></span>
                  <span className="w">Why?</span>
                </button>
                {!wide && open && <div className="panel why" id="why">{why}</div>}
              </li>
            );
          })}
        </ol>
        <div className="act">
          {active ? <button className="btn go" onClick={begin}>Continue workout</button>
            : resting ? <><a className="btn" href={href('plan')}>See the plan</a><button className="btn" onClick={begin}>Train now anyway</button></>
              : <><button className="btn go" onClick={begin}>Start workout</button><a className="btn" href={href('change')}>Change today</a></>}
        </div>
      </main>
      {wide && why && <aside className="panel why" id="why" aria-live="polite">{why}</aside>}
      {resting && wide && <p className="stamp">{longDate(today)}</p>}
    </>
  );
}

function Why({ item, snap, today, editing, setEditing, canEdit, onWeight }: {
  item: SessionItem; snap: Snapshot; today: string; editing: boolean; setEditing: (on: boolean) => void; canEdit: boolean; onWeight: (w: SessionItem['override']) => void;
}) {
  const p = item.prescription;
  const w = item.override ?? p.weight;
  if (editing && w) return <><h2>{exercise(p.exerciseId).name}</h2><p className="was">Your choice is kept and becomes the new starting point.</p><WeightPicker id={p.exerciseId} equipment={snap.equipment} value={w} suggested={p.weight} onPick={onWeight} onClose={() => setEditing(false)} /></>;
  return (
    <>
      {item.override && <p className="yours">You chose {weight(item.override)}. <button className="link" onClick={() => onWeight(undefined)}>Use the suggestion</button></p>}
      <Reasons p={p} today={today} />
      <p className="row">
        {canEdit && w && <button className="link" onClick={() => setEditing(true)}>Use a different weight</button>}
        <a className="link" href={href(`exercises/${p.exerciseId}`)}>How to do it</a>
      </p>
    </>
  );
}
