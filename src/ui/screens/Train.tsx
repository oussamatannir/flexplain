import { useCallback, useEffect, useRef, useState } from 'react';
import { exercise } from '../../content/exercises.ts';
import type { ExerciseId, NextSet, Session, SessionItem, SetResult, Snapshot } from '../../contracts/types.ts';
import { Icon, plateText, Plates, SetMarks, Stepper, Title, useNow, useWide, WeightPicker } from '../bits.tsx';
import { HOWTO } from '../content.ts';
import { engine } from '../deps.ts';
import { clock, num, plural, targetText, weight } from '../format.ts';
import { lineOf } from '../lines.ts';
import { go } from '../router.ts';
import { activeSession, discard, dropLast, log, skip, useWeight } from '../session.ts';
import { platesOn, tintOf, useScene } from '../stage.tsx';
import { change, forgetTrain, getState, loadTrain, saveTrain, say, type TrainNote } from '../state.ts';

/** Keeps the screen on while training. Browsers drop the lock when the tab is hidden, so it is asked for again. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.hidden || !('wakeLock' in navigator)) return;
      try { lock = await navigator.wakeLock.request('screen'); if (gone) void lock.release(); } catch { /* low battery, or not allowed */ }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, []);
}
let audio: AudioContext | null = null;
/** The two tones are booked ahead on the audio clock, so they are on time in a hidden tab too. Returns a cancel function. */
function bookTones(seconds: number): () => void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const ctx = audio;
    const tones = [0, 0.22].map((later, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const at = ctx.currentTime + seconds + later;
      o.frequency.value = i ? 784 : 587;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.18, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + 0.55);
      return o;
    });
    return () => tones.forEach((o) => { try { o.stop(); } catch { /* already over */ } });
  } catch { return () => {}; }
}

const isDone = (i: SessionItem, snap: Snapshot) => i.skipped || engine.nextSet(i, snap.equipment).kind === 'finished';

export function Train({ snap }: { snap: Snapshot }) {
  const session = activeSession(snap);
  useEffect(() => { if (!session) go('today', true); }, [session]);
  return session ? <Workout key={session.id} snap={snap} session={session} /> : null;
}

function Workout({ snap, session }: { snap: Snapshot; session: Session }) {
  const wide = useWide();
  const now = useNow(250);
  useWakeLock();
  const { items } = session;
  const firstOpen = () => Math.max(0, items.findIndex((i) => !isDone(i, snap)));
  const fresh = (item: number): TrainNote => ({ sessionId: session.id, item, phase: 'work', at: null, done: null, extraRest: 0, restOver: false });
  const [note, setNote] = useState<TrainNote>(() => {
    const kept = loadTrain();
    return kept && kept.sessionId === session.id && items[kept.item] ? kept : { ...fresh(firstOpen()), restOver: false };
  });
  const update = useCallback((part: Partial<TrainNote>) => setNote((n) => { const next = { ...n, ...part }; saveTrain(next); return next; }), []);
  const [picking, setPicking] = useState(false);
  const [help, setHelp] = useState(false);
  const [ending, setEnding] = useState(false);
  const busy = useRef(false);

  const index = Math.min(note.item, items.length - 1);
  const item = items[index]!;
  const p = item.prescription;
  const e = exercise(p.exerciseId);
  const seconds = e.measure === 'seconds';
  const next = engine.nextSet(item, snap.equipment);
  const allDone = items.every((i) => isDone(i, snap));

  // Rest runs from the end of the last set, whichever exercise it belonged to, so it survives a reload and a hidden tab.
  const last = items.flatMap((i, n) => i.results.map((r) => ({ r, n }))).sort((a, b) => b.r.at - a.r.at)[0];
  const lastItem = last ? items[last.n]! : null;
  const restEnds = last && lastItem ? last.r.at + (lastItem.prescription.restSeconds + note.extraRest) * 1000 : 0;
  const resting = note.phase === 'work' && note.at === null && !note.restOver && !allDone && restEnds > now;
  const left = (restEnds - now) / 1000;

  const barWeight = next.kind === 'finished' ? item.override ?? p.weight : next.weight;
  useScene({ play: p.exerciseId, plates: platesOn(p.exerciseId, barWeight, snap.equipment), tint: tintOf(p.exerciseId), line: e.slot, view: { across: wide ? 0.76 : 0.5, zoom: wide ? 0.84 : 1 } });

  useEffect(() => {
    if (!resting) return;
    const cancel = getState().snap?.settings.sound ? bookTones(Math.max(0, (restEnds - Date.now()) / 1000)) : () => {};
    const buzz = setTimeout(() => { navigator.vibrate?.([180, 90, 180]); }, Math.max(0, restEnds - Date.now()));
    return () => { if (Date.now() < restEnds - 150) cancel(); clearTimeout(buzz); };
  }, [resting, restEnds]);
  const holding = seconds && note.phase === 'work' && note.at !== null;
  const held = holding ? Math.max(0, (now - note.at!) / 1000) : 0;
  useEffect(() => { document.title = resting ? `Rest ${clock(left)}` : `${e.name} · Flexplain`; });

  const w = next.kind === 'find' || next.kind === 'found' || next.kind === 'work' ? (next.weight ?? null) : null;
  const goal = next.kind === 'find' ? 8 : p.target.high;
  const before = item.results[item.results.length - 1];

  const endSet = () => {
    if (seconds) update({ phase: 'log', at: Date.now(), done: Math.max(1, Math.round((Date.now() - note.at!) / 1000)) });
    else update({ phase: 'log', at: Date.now(), done: before && !before.finding ? before.done : goal });
  };
  const save = async (left: SetResult['left']) => {
    if (busy.current || note.done === null || next.kind === 'finished') return;
    busy.current = true;
    const result: SetResult = { weight: w, done: note.done, left, at: note.at ?? Date.now(), ...(next.kind === 'find' ? { finding: true } : {}) };
    await change(log(session.id, index, result));
    busy.current = false;
    const after = getState().snap;
    const s = after && activeSession(after);
    if (!after || !s) return;
    const stay = !isDone(s.items[index]!, after);
    const open = s.items.findIndex((i, n) => n > index && !isDone(i, after));
    const go2 = stay || s.items.every((i) => isDone(i, after)) ? index : open >= 0 ? open : Math.max(0, s.items.findIndex((i) => !isDone(i, after)));
    update({ ...fresh(go2) });
  };
  const jump = (n: number) => { setPicking(false); setHelp(false); update({ item: n, phase: 'work', at: null, done: null }); };
  const undo = async () => {
    if (!last) return;
    await change(dropLast(session.id, last.n));
    update({ item: last.n, phase: 'log', at: last.r.at, done: last.r.done });
  };
  const toggleSkip = async () => {
    await change(skip(session.id, index, !item.skipped));
    if (!item.skipped) { const open = items.findIndex((i, n) => n !== index && n > index && !isDone(i, snap)); if (open >= 0) jump(open); }
  };
  const finish = async () => {
    const id = session.id;
    if (!items.some((i) => i.results.length)) { await change(discard(id)); forgetTrain(); go('today', true); say('Workout closed. Nothing was saved, because no set was done.'); return; }
    await change((s) => engine.finish(s, id, Date.now()));
    forgetTrain();
    go(`finish/${encodeURIComponent(id)}`, true);
  };

  const plates = w && e.load === 'barbell' ? engine.platesFor(w, snap.equipment) : null;
  const openSets = items.reduce((n, i) => n + (isDone(i, snap) ? 0 : Math.max(1, i.prescription.sets - i.results.filter((r) => !r.finding).length)), 0);
  const phase = allDone ? 'over' : note.phase === 'log' ? 'log' : holding ? 'hold' : resting ? 'rest' : 'work';
  return (
    <main className="train" data-phase={phase} style={{ ['--line' as string]: lineOf(p.exerciseId) }}>
      <header className="train-top">
        <b>{session.name}</b>
        <span className="elapsed">{clock((now - (session.startedAt ?? now)) / 1000)}</span>
        <button className="btn slim" onClick={() => (allDone ? void finish() : setEnding(true))}>End workout</button>
      </header>
      <Track items={items} index={index} snap={snap} onJump={jump} />
      <section className="floor-talk">
        {phase === 'over' ? (
          <>
            <Title key="over">That was the last set.</Title>
            <p className="lead">See what changes next time, and why.</p>
          </>
        ) : (
          <>
            <Title key={p.exerciseId}>{e.name}</Title>
            {next.kind !== 'find' && <SetMarks item={item} current={next.kind === 'work' ? next.setNumber : next.kind === 'found' ? 1 : null} seconds={seconds} />}
          </>
        )}
        {phase === 'rest' && <Rest left={left} total={(lastItem?.prescription.restSeconds ?? 60) + note.extraRest} next={next} target={targetText(p)} />}
        {phase === 'work' && (picking && w ? (
          <WeightPicker id={p.exerciseId} equipment={snap.equipment} value={w} suggested={p.weight} onClose={() => setPicking(false)}
            onPick={(x) => { void change(useWeight(session.id, index, x)); setPicking(false); }} />
        ) : (
          <div className="target">
            <p className="huge">{w ? <>{num(w.value)}<i>{w.unit}</i></> : <>{goal}<i>{seconds ? 'seconds' : 'reps'}</i></>}</p>
            <p className="goal">{next.kind === 'find' ? '8 reps to test' : targetText(p)}</p>
            {plates && <div className="load"><Plates plates={plates} /><span>{plateText(plates)}</span></div>}
            {next.kind !== 'finished' && next.text && <p className="coach">{next.text}</p>}
            {next.kind === 'finished' && <p className="coach">{item.skipped ? 'You skipped this one.' : 'This exercise is done.'}</p>}
          </div>
        ))}
        {phase === 'hold' && <div className="target"><p className="huge" role="timer">{Math.floor(held)}<i>s</i></p><p className="goal">Hold for {targetText(p)}</p></div>}
        {phase === 'log' && (
          <div className="target log">
            <Stepper label={seconds ? 'seconds held' : 'reps done'} value={note.done ?? goal} min={0} max={seconds ? 600 : 60} step={seconds ? 5 : 1} onChange={(done) => update({ done })} />
            <p className="goal">{seconds ? 'seconds held' : `reps done${e.perSide ? ', each side' : ''}`}</p>
          </div>
        )}
        <div className="act">
          {phase === 'over' && <button className="btn go" onClick={finish}>Finish workout</button>}
          {phase === 'rest' && <><button className="btn go" onClick={() => update({ restOver: true })}>Start next set</button><button className="btn" onClick={() => update({ extraRest: note.extraRest + 30 })}>30 s more</button></>}
          {phase === 'work' && !picking && (next.kind === 'finished'
            ? <button className="btn go" onClick={() => jump(firstOpen())}>Next exercise</button>
            : seconds ? <button className="btn go" onClick={() => update({ at: Date.now(), restOver: true })}>Start the hold</button>
              : <button className="btn go" onClick={endSet}>I finished the set</button>)}
          {phase === 'hold' && <button className="btn go" onClick={endSet}>Stop</button>}
          {phase === 'log' && (seconds
            ? <button className="btn go" onClick={() => void save(null)}>Save hold</button>
            : (
              <fieldset className="effort">
                <legend>How many more could you have done?</legend>
                {([0, 1, 2, 3, 4] as const).map((n) => <button key={n} className="btn go" aria-label={n === 4 ? '4 or more' : `${n} more`} onClick={() => void save(n)}>{n === 4 ? '4+' : n}</button>)}
              </fieldset>
            ))}
        </div>
        <div className="extras">
          {phase === 'work' && !picking && w && next.kind !== 'find' && <button className="link" onClick={() => setPicking(true)}>Other weight</button>}
          {phase !== 'over' && phase !== 'log' && <button className="link" onClick={() => setHelp(!help)} aria-expanded={help}>How to do it</button>}
          {(phase === 'work' || phase === 'rest') && <button className="link" onClick={toggleSkip}>{item.skipped ? 'Do it after all' : 'Skip exercise'}</button>}
          {phase === 'log' && <button className="link" onClick={() => update({ phase: 'work', at: null, done: null, restOver: true })}>Not finished yet</button>}
          {last && (phase === 'rest' || phase === 'work' || phase === 'over') && <button className="link" onClick={undo}>Fix last set</button>}
        </div>
      </section>
      {help && phase !== 'over' && <Help id={p.exerciseId} onClose={() => setHelp(false)} />}
      {ending && <Ending sets={openSets} any={items.some((i) => i.results.length > 0)} onStay={() => setEnding(false)} onEnd={finish} />}
    </main>
  );
}

function Rest({ left, total, next, target }: { left: number; total: number; next: NextSet; target: string }) {
  const w = next.kind !== 'finished' ? next.weight : null;
  return (
    <div className="target rest">
      <p className="huge" role="timer" aria-label={`Rest, ${Math.ceil(left)} seconds left`}>{clock(Math.ceil(left))}<i>rest</i></p>
      <div className="drain" aria-hidden="true"><span style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / total))})` }} /></div>
      <p className="goal">Next: {next.kind === 'find' ? `try ${weight(next.weight)}, 8 reps` : `${w ? `${weight(w)}, ` : ''}${target}`}</p>
      {next.kind !== 'finished' && next.text && <p className="coach">{next.text}</p>}
    </div>
  );
}

/** The whole workout as one painted line: a stretch per exercise, a mark per set. */
function Track({ items, index, snap, onJump }: { items: SessionItem[]; index: number; snap: Snapshot; onJump: (n: number) => void }) {
  return (
    <nav className="track" aria-label="Exercises in this workout">
      {items.map((i, n) => {
        const done = i.results.filter((r) => !r.finding).length;
        const sets = Math.max(i.prescription.sets, done);
        const over = isDone(i, snap);
        return (
          <button key={i.prescription.exerciseId} style={{ flexGrow: sets, ['--line' as string]: lineOf(i.prescription.exerciseId) }} aria-current={n === index ? 'step' : undefined}
            data-over={over || undefined} data-skipped={i.skipped || undefined} onClick={() => onJump(n)}
            aria-label={`${exercise(i.prescription.exerciseId).name}, ${i.skipped ? 'skipped' : `${done} of ${plural(sets, 'set')} done`}`}>
            <span className="ticks">{Array.from({ length: sets }, (_, k) => <i key={k} data-on={k < done || undefined} />)}</span>
            <span className="name">{exercise(i.prescription.exerciseId).name}</span>
          </button>
        );
      })}
    </nav>
  );
}

function Help({ id, onClose }: { id: ExerciseId; onClose: () => void }) {
  const h = HOWTO[id];
  return (
    <aside className="panel help" aria-label={`How to do the ${exercise(id).name}`}>
      <button className="icon-btn shut" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      <h2>{exercise(id).name}</h2>
      {h && <><ol className="steps">{h.steps.map((s) => <li key={s}>{s}</li>)}</ol><p className="hint">Feel it here: {h.feel}</p></>}
      <p className="hint">If it hurts, stop, and ask a professional.</p>
    </aside>
  );
}

function Ending({ sets, any, onStay, onEnd }: { sets: number; any: boolean; onStay: () => void; onEnd: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="panel ask-box" onCancel={onStay} aria-labelledby="end-title">
      <h2 id="end-title">{any ? `End with ${plural(sets, 'set')} left?` : 'Close this workout?'}</h2>
      <p>{any ? 'What you did is saved. The rest is not made up later.' : 'You have not done a set yet, so nothing is saved.'}</p>
      <div className="row"><button className="btn go small" onClick={onStay}>Keep training</button><button className="btn" onClick={onEnd}>{any ? 'End workout' : 'Close workout'}</button></div>
    </dialog>
  );
}
