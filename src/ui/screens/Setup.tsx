import { useEffect, useMemo, useState } from 'react';
import { exercise } from '../../content/exercises.ts';
import type { Equipment, ExerciseId, Profile, Snapshot, Unit, Weight } from '../../contracts/types.ts';
import { Choice, Icon, Title, useWide } from '../bits.tsx';
import { engine } from '../deps.ts';
import { EquipmentEditor, NOTHING, readNumber } from '../equipment.tsx';
import { num, plural } from '../format.ts';
import { lineOf } from '../lines.ts';
import { go } from '../router.ts';
import { newAnswers } from '../session.ts';
import { tintOf, useScene } from '../stage.tsx';
import { change, put, say, switchTo } from '../state.ts';

const STEPS = ['Goal', 'Time', 'Equipment', 'You'] as const;
const QUESTION = ['What do you want most?', 'How much time do you have?', 'What can you train with?', 'A little about you'];
const guessUnit = (): Unit => (/-(US|LR|MM)$/.test(navigator.language) ? 'lb' : 'kg');

/** First answers, or changed answers when there is a plan already. */
export function Setup({ mine }: { mine: Snapshot | null }) {
  // Someone with the example open may have a plan of their own already. Then this screen changes that one.
  const [found, setFound] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!mine) void switchTo('mine').then((ok) => { if (ok) setFound(true); }); }, []);
  return <Questions key={found ? 'found' : 'first'} mine={mine} />;
}
function Questions({ mine }: { mine: Snapshot | null }) {
  const wide = useWide();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<Profile>(mine?.profile ?? { goal: 'muscle', daysPerWeek: 3, minutes: 45, experience: 'new', unit: guessUnit(), body: 'male', known: {} });
  const [equipment, setEquipment] = useState<Equipment>(mine?.equipment ?? NOTHING);
  const [saving, setSaving] = useState(false);
  const set = (part: Partial<Profile>) => setProfile({ ...profile, ...part });
  const now = useMemo(() => Date.now(), []);
  const draft = useMemo(() => engine.newSnapshot(profile, equipment, now), [profile, equipment, now]);
  const shown = (step === 2 ? draft.plan.templates[0]?.exercises.find((e) => exercise(e.id).load !== 'none') : draft.plan.templates[0]?.exercises[step === 1 ? 1 : 0]) ?? draft.plan.templates[0]?.exercises[0];
  const show = shown?.id ?? 'squat';
  useScene({ play: show, tint: tintOf(show), line: exercise(show).slot, view: { across: wide ? 0.62 : 0.5, zoom: 0.95 } });

  const save = async () => {
    setSaving(true);
    if (mine) {
      await change(newAnswers(profile, equipment, Date.now()));
      say('Your plan follows the new answers.');
    } else await put('mine', engine.newSnapshot(profile, equipment, Date.now()));
    go('today');
  };
  const next = () => (step < 3 ? setStep(step + 1) : void save());
  return (
    <>
      <main className="side setup" data-step={step}>
        <nav className="step-line" aria-label="Setup steps">
          {STEPS.map((s, i) => (
            <button key={s} type="button" aria-current={i === step ? 'step' : undefined} data-done={i < step || undefined} disabled={!mine && i > step} onClick={() => setStep(i)}>{s}</button>
          ))}
        </nav>
        <Title key={step}>{mine && step === 0 ? 'Change your answers' : QUESTION[step]}</Title>
        <div className="answers" key={`a${step}`}>
          {step === 0 && (
            <Choice className="tall" label="Goal" hideLabel value={profile.goal} onChange={(goal) => set({ goal })} options={[
              { value: 'strength', text: 'Get stronger', note: 'Heavier weights, fewer reps, longer rests' },
              { value: 'muscle', text: 'Build muscle', note: 'Medium weights, 8 to 12 reps, more sets' },
              { value: 'fitness', text: 'Stay fit', note: 'Medium weights, fewer sets, shorter rests' }]} />
          )}
          {step === 1 && (
            <>
              <Choice label="Days a week" value={profile.daysPerWeek} onChange={(daysPerWeek) => set({ daysPerWeek })} options={[{ value: 2, text: '2 days' }, { value: 3, text: '3 days' }, { value: 4, text: '4 days' }]} />
              <Choice label="Minutes each time" value={profile.minutes} onChange={(minutes) => set({ minutes })} options={[{ value: 20, text: '20' }, { value: 30, text: '30' }, { value: 45, text: '45' }, { value: 60, text: '60' }]} />
              <p className="hint">You can change this for a single day later, when life gets in the way.</p>
            </>
          )}
          {step === 2 && (
            <>
              <Choice label="Weights in" value={profile.unit} onChange={(unit) => { if (unit !== profile.unit) { set({ unit, known: {} }); setEquipment({ ...NOTHING, bench: equipment.bench, pullUpBar: equipment.pullUpBar }); } }}
                options={[{ value: 'kg', text: 'Kilograms' }, { value: 'lb', text: 'Pounds' }]} />
              <EquipmentEditor key={profile.unit} value={equipment} unit={profile.unit} onChange={setEquipment} />
              <p className="hint">Nothing at all is fine too. You get exercises that need only the floor.</p>
            </>
          )}
          {step === 3 && (
            <>
              <Choice label="Strength training so far" value={profile.experience} onChange={(experience) => set({ experience })} options={[
                { value: 'new', text: 'New to it' }, { value: 'some', text: 'Some months' }, { value: 'regular', text: 'Over a year' }]} />
              <Known draft={draft} profile={profile} onChange={(known) => set({ known })} />
              <p className="hint">If something hurts, stop and ask a professional. Flexplain gives general fitness information, not medical advice.</p>
            </>
          )}
        </div>
        <div className="act">
          <button className="btn go" disabled={saving} onClick={next}>{step < 3 ? 'Next' : mine ? 'Use these answers' : 'Show my workout'}</button>
          {step > 0 ? <button className="btn" onClick={() => setStep(step - 1)}><Icon name="back" size={18} />Back</button>
            : <button className="btn" onClick={() => go(mine ? 'settings' : 'welcome')}>Cancel</button>}
          {mine && step < 3 && <button className="btn" disabled={saving} onClick={save}>Save now</button>}
        </div>
      </main>
      <aside className="panel preview" aria-label="Your plan so far">
        <h2>Your plan so far</h2>
        <p className="was">{plural(profile.daysPerWeek, 'day')} a week, up to {profile.minutes} minutes</p>
        <div className="scroll">
          {draft.plan.templates.map((t, i) => (
            <div className="day" key={i}>
              <b>{t.name}</b>
              <ul>{t.exercises.map((e) => <li key={e.id} style={{ ['--line' as string]: lineOf(e.id) }}>{exercise(e.id).name}</li>)}</ul>
            </div>
          ))}
          {draft.plan.notes.map((n) => <p className="note" key={n}>{n}</p>)}
        </div>
      </aside>
    </>
  );
}

function Known({ draft, profile, onChange }: { draft: Snapshot; profile: Profile; onChange: (k: Profile['known']) => void }) {
  const loaded = [...new Set(draft.plan.templates.flatMap((t) => t.exercises.map((e) => e.id)))].filter((id) => ['dumbbell', 'dumbbells', 'barbell'].includes(exercise(id).load));
  if (!loaded.length) return null;
  return (
    <details className="known">
      <summary>I know some of my weights</summary>
      <p className="hint">Leave a box empty and your first session finds the weight with you.</p>
      <div className="known-grid">{loaded.map((id) => <KnownField key={id} id={id} unit={profile.unit} value={profile.known[id]} onChange={(w) => { const k = { ...profile.known }; if (w) k[id] = w; else delete k[id]; onChange(k); }} />)}</div>
    </details>
  );
}
function KnownField({ id, unit, value, onChange }: { id: ExerciseId; unit: Unit; value: Weight | undefined; onChange: (w: Weight | null) => void }) {
  const [text, setText] = useState(value ? num(value.value) : '');
  const bad = text.trim() !== '' && readNumber(text) === null;
  return (
    <label className="field">{exercise(id).name}
      <span><input inputMode="decimal" size={5} value={text} aria-invalid={bad || undefined} onChange={(e) => { setText(e.target.value); const n = readNumber(e.target.value); onChange(n === null ? null : { value: n, unit }); }} /> {unit}</span>
    </label>
  );
}
