import { useState } from 'react';
import { asset, WELCOME_PHOTO } from '../content.ts';
import { ReasonLine, Title, useTight, useWide } from '../bits.tsx';
import { go, here } from '../router.ts';
import { tintOf, useScene } from '../stage.tsx';
import { getState, openExample, switchTo } from '../state.ts';
import type { Prescription } from '../../contracts/types.ts';

/** A made-up number that shows what the app does. Labelled as an example on screen. */
const DEMO: Prescription = {
  exerciseId: 'deadlift', sets: 2, target: { low: 8, high: 12 }, required: 12, restSeconds: 150, weight: { value: 62.5, unit: 'kg' }, finding: false,
  amount: { from: 60, to: 62.5, unit: 'kg' }, last: null, headline: '', reasons: [{ code: 'ready', title: 'You did 12 and 12 reps', detail: 'That is the top of your range with 2 or more left, so you go up one step.', delta: 2.5 }],
};

export function Welcome({ own }: { own: boolean }) {
  const wide = useWide();
  const tight = useTight();
  const [busy, setBusy] = useState(false);
  useScene({ play: 'deadlift', tint: tintOf('deadlift'), line: 'hinge', view: { across: tight ? 0.6 : wide ? 0.57 : 0.5, zoom: tight ? 0.8 : wide ? 1 : 0.95 } });
  const example = async () => {
    setBusy(true);
    await openExample();
    // Saving takes a moment; whoever went somewhere else meanwhile stays there.
    if (getState().snap && ['', 'welcome'].includes(here())) go('today');
    setBusy(false);
  };
  return (
    <>
      <main className="side welcome">
        <Title>The trainer that shows why.</Title>
        <p className="lead">It plans your strength training for home or a basic gym, and opens every number so you can check it.</p>
        <div className="act">
          {own
            ? <button className="btn go" onClick={async () => { await switchTo('mine'); go('today'); }}>Open my plan</button>
            : <button className="btn go" onClick={() => go('setup')}>Build my plan</button>}
          <button className="btn" disabled={busy} onClick={example}>Look around with example data</button>
        </div>
        <p className="fine">No account. What you enter stays in this browser. General fitness information, not medical advice.</p>
      </main>
      <aside className="panel demo" aria-label="Example of an explained number">
        <img className="photo" src={asset(WELCOME_PHOTO.src)} width={WELCOME_PHOTO.width} height={WELCOME_PHOTO.height} alt={WELCOME_PHOTO.alt} />
        <h2>Deadlift today: 62.5 kg. Why?</h2>
        <p className="was">Example. Last time it was 60 kg.</p>
        <ReasonLine p={DEMO} />
        <dl className="reasons"><div><dt>{DEMO.reasons[0]!.title}</dt><dd className="delta">+2.5 kg</dd><dd>{DEMO.reasons[0]!.detail}</dd></div></dl>
      </aside>
    </>
  );
}
