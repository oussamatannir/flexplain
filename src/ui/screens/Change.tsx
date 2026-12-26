import { useMemo, useState } from 'react';
import { exercise } from '../../content/exercises.ts';
import type { BodyArea, Change as ChangeKind, Equipment, ExerciseId, Rebuilt, SessionItem, Snapshot } from '../../contracts/types.ts';
import { Choice, Title, useLow, useNow, useWide } from '../bits.tsx';
import { engine } from '../deps.ts';
import { EquipmentEditor } from '../equipment.tsx';
import { headlineValue, plural } from '../format.ts';
import { lineOf } from '../lines.ts';
import { go } from '../router.ts';
import { acceptRebuild, original } from '../session.ts';
import { useScene } from '../stage.tsx';
import { change, say } from '../state.ts';

const AREAS: Record<BodyArea, string> = { neck: 'Neck', shoulder: 'Shoulder', elbow: 'Elbow', wrist: 'Wrist', lower_back: 'Lower back', hip: 'Hip', knee: 'Knee', ankle: 'Ankle' };

export function Change({ snap }: { snap: Snapshot }) {
  const wide = useWide();
  const now = useNow();
  const due = engine.dueToday(snap, now) ?? engine.upcoming(snap, now, 1)[0];
  const [kind, setKind] = useState<ChangeKind['kind']>('time');
  const [minutes, setMinutes] = useState<10 | 20 | 30 | 45>(20);
  const [gear, setGear] = useState<Equipment>(snap.equipment);
  const [areas, setAreas] = useState<BodyArea[]>([]);
  useScene({ away: true, view: { across: wide ? 0.9 : 0.5 } });
  const session = due && original(due);
  const wanted: ChangeKind | null = kind === 'time' ? { kind, minutes } : kind === 'equipment' ? { kind, equipment: gear } : areas.length ? { kind, areas } : null;
  const key = JSON.stringify(wanted);
  const day = engine.dayOf(now);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const next = useMemo(() => (session && wanted ? engine.rebuild(snap, session, wanted, Date.now()) : null), [key, snap, day]);
  if (!session || !due) return null;
  const differs = next !== null && next.changes.length > 0;
  const accept = async () => {
    if (!next) return;
    await change(acceptRebuild(due, next, Date.now()));
    go('today');
    say('Today is changed. You can undo it on this screen.');
  };
  return (
    <main className="change">
      <section className="ask">
        <Title>What changed today?</Title>
        <Choice className="tall" label="Reason" hideLabel value={kind} onChange={setKind} options={[{ value: 'time', text: 'Less time' }, { value: 'equipment', text: 'Other equipment' }, { value: 'sore', text: 'Something is sore' }]} />
        <div className="answers">
          {kind === 'time' && <Choice label="Minutes you have" value={minutes} onChange={setMinutes} options={[{ value: 10, text: '10' }, { value: 20, text: '20' }, { value: 30, text: '30' }, { value: 45, text: '45' }]} />}
          {kind === 'equipment' && <EquipmentEditor value={gear} unit={snap.profile.unit} onChange={setGear} />}
          {kind === 'sore' && (
            <fieldset className="choice"><legend>Where?</legend>
              <div className="chips">{(Object.keys(AREAS) as BodyArea[]).map((a) => (
                <button type="button" key={a} className="chip" aria-pressed={areas.includes(a)} onClick={() => setAreas(areas.includes(a) ? areas.filter((x) => x !== a) : [...areas, a])}>{AREAS[a]}</button>
              ))}</div>
            </fieldset>
          )}
        </div>
      </section>
      <section className="swap" aria-label="Your workout before and after">
        <div className="swap-head">
          <h2>As planned <small>{engine.minutesOf(session.items)} min</small></h2>
          <h2>{next ? <>Changed <small>{next.minutes} min</small></> : <>Changed <small>choose first</small></>}</h2>
        </div>
        <div className="scroll">
          <Lanes before={session.items} next={next} />
          {next?.advice && <p className="note strong">{next.advice}</p>}
          {next && !differs && <p className="note">Nothing has to change. The workout already fits.</p>}
        </div>
        <div className="act">
          <button className="btn go" disabled={!differs} onClick={accept}>Use this workout</button>
          <button className="btn" onClick={() => go('today')}>Keep it as planned</button>
        </div>
        {due.before && <p className="hint">This replaces the change you made earlier today.</p>}
      </section>
    </main>
  );
}

const WORD: Record<Rebuilt['changes'][number]['what'], string> = { dropped: 'Left out', moved: 'Next session', 'fewer-sets': 'Fewer sets', swapped: 'Swapped' };
/** Old and new session side by side, joined by each exercise's own line. A line that stops is work given up. */
function Lanes({ before, next }: { before: SessionItem[]; next: Rebuilt | null }) {
  // Shorter rows on a low laptop screen, so the advice under them is seen without scrolling.
  const ROW = useLow() ? 50 : 62;
  const after = next?.items ?? [];
  const change = (id: ExerciseId) => next?.changes.filter((c) => c.exerciseId === id) ?? [];
  const targetOf = (id: ExerciseId) => {
    const to = change(id).find((c) => c.what === 'swapped')?.to ?? id;
    return after.findIndex((i) => i.prescription.exerciseId === to);
  };
  const wide = useWide();
  const fate = (id: ExerciseId) => next !== null && targetOf(id) < 0 && WORD[change(id)[0]?.what ?? 'dropped'];
  const rows = Math.max(before.length, after.length);
  return (
    <div className="lanes" style={{ height: rows * ROW }}>
      <ol>{before.map((i) => <Lift key={i.prescription.exerciseId} item={i} height={ROW} gone={!wide && fate(i.prescription.exerciseId)} />)}</ol>
      <svg viewBox={`0 0 100 ${rows * ROW}`} preserveAspectRatio="none" aria-hidden="true">
        {before.map((i, n) => {
          const id = i.prescription.exerciseId;
          const y = n * ROW + ROW / 2;
          const to = next ? targetOf(id) : n;
          const end = to * ROW + ROW / 2;
          return <path key={id} d={to < 0 ? `M0 ${y}H34` : `M0 ${y}C50 ${y} 50 ${end} 100 ${end}`} stroke={lineOf(id)} strokeWidth="5" fill="none" vectorEffect="non-scaling-stroke" opacity={to < 0 ? 0.55 : 1} />;
        })}
      </svg>
      <ol>{after.map((i) => <Lift key={i.prescription.exerciseId} item={i} height={ROW} />)}</ol>
      {wide && <ul className="gone" style={{ ['--rows' as string]: rows }}>
        {before.map((i, n) => fate(i.prescription.exerciseId) && (
          <li key={i.prescription.exerciseId} style={{ top: n * ROW }}><span>{fate(i.prescription.exerciseId)}</span></li>
        ))}
      </ul>}
      <ul className="sr">{next?.changes.map((c, n) => <li key={n}>{c.text}</li>)}</ul>
    </div>
  );
}
function Lift({ item, height, gone }: { item: SessionItem; height: number; gone?: string | false }) {
  const p = item.prescription;
  const v = headlineValue(item);
  return <li style={{ height }}><b>{exercise(p.exerciseId).name}</b><small>{gone ? <strong>{gone}</strong> : <>{plural(p.sets, 'set')}, {v.n} {v.unit}</>}</small></li>;
}
