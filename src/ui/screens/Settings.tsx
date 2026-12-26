import { useEffect, useRef, useState } from 'react';
import type { Space } from '../../contracts/store.ts';
import type { Snapshot } from '../../contracts/types.ts';
import { saveBackup } from '../backup.ts';
import { Choice, Icon, Switch, Title, useNow } from '../bits.tsx';
import { engine, store } from '../deps.ts';
import { equipmentText } from '../equipment.tsx';
import { ago, plural, upperFirst } from '../format.ts';
import { go, href } from '../router.ts';
import { useScene } from '../stage.tsx';
import { change, deleteAll, importText, say, switchTo } from '../state.ts';

const GOAL = { strength: 'Get stronger', muscle: 'Build muscle', fitness: 'Stay fit' } as const;

export function Settings({ snap, space }: { snap: Snapshot | null; space: Space | null }) {
  useScene({ away: true });
  const now = useNow();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const example = space === 'example';
  const profile = (part: Partial<Snapshot['profile']>) => void change((s) => ({ ...s, profile: { ...s.profile, ...part } }));
  const settings = (part: Partial<Snapshot['settings']>) => void change((s) => ({ ...s, settings: { ...s.settings, ...part } }));
  const backup = async () => {
    const r = await saveBackup();
    setMessage(r);
    if (r.ok && !example) settings({ lastBackupAt: Date.now() });
  };
  const restore = async (f: File | undefined) => {
    if (!f) return;
    // Far above any real backup; the store checks the exact limit.
    const text = f.size > 30_000_000 ? null : await f.text().catch(() => null);
    const r = text === null ? { ok: false, text: 'This file is too big, or it cannot be read. A Flexplain backup is a small .json file.' } : await importText(text);
    if (file.current) file.current.value = '';
    setMessage(r);
    if (r.ok) { go('today'); say(r.text); }
  };
  const keep = async () => {
    const r = await store.keepData().catch(() => 'unknown' as const);
    setMessage({ ok: r === 'kept', text: r === 'kept' ? 'This browser will keep your data until you delete it.' : 'This browser does not promise to keep the data. Save a backup now and then.' });
  };
  const last = snap?.settings.lastBackupAt;
  return (
    <main className="settings">
      <Title>Settings</Title>
      <div className="settings-grid">
        {snap && (
          <section>
            <h2>Training</h2>
            <dl className="answers-now">
              <div><dt>Goal</dt><dd>{GOAL[snap.profile.goal]}</dd></div>
              <div><dt>Time</dt><dd>{plural(snap.profile.daysPerWeek, 'day')} a week, {snap.profile.minutes} minutes</dd></div>
              <div><dt>You own</dt><dd>{upperFirst(equipmentText(snap.equipment))}</dd></div>
            </dl>
            {example
              ? <button className="btn" onClick={async () => { if (await switchTo('mine')) { go('today'); say('This is your own plan.'); } else go('setup'); }}>Open my own plan</button>
              : <a className="btn" href={href('setup')}>Change these answers</a>}
          </section>
        )}
        {snap && (
          <section>
            <h2>Display</h2>
            <Choice label="Units" value={snap.profile.unit} onChange={(unit) => profile({ unit })} options={[{ value: 'kg', text: 'kg' }, { value: 'lb', text: 'lb' }]} />
            <Switch label="Less motion" note="The body stands still. Your system setting counts too." on={snap.settings.motion === 'reduced'} onChange={(on) => settings({ motion: on ? 'reduced' : 'system' })} />
            <Switch label="Sound when a rest is over" on={snap.settings.sound} onChange={(sound) => settings({ sound })} />
          </section>
        )}
        <section>
          <h2>Your data</h2>
          <p className="hint">{example ? 'Example data is not part of a backup.' : `Everything is in this browser and nowhere else. ${last ? `Last backup: ${ago(engine.dayOf(last), engine.dayOf(now))}.` : 'There is no backup yet.'}`}</p>
          <div className="stack">
            <button className="btn" onClick={backup} disabled={!snap || example}>Save a backup</button>
            <button className="btn" onClick={() => file.current?.click()}>Restore a backup</button>
            <input ref={file} type="file" accept=".json,application/json" className="sr" tabIndex={-1} aria-label="Backup file" onChange={(e) => void restore(e.target.files?.[0])} />
            <button className="btn" onClick={keep}>Ask the browser to keep it</button>
            <button className="btn danger" onClick={() => setAsking(true)}>Delete everything</button>
          </div>
          {message && <p className={message.ok ? 'note' : 'note strong'} role="status">{message.text}</p>}
        </section>
        <section>
          <h2>About</h2>
          <ul className="mini links">
            <li><a href={href('rules')}>How the rules work<Icon name="next" size={18} /></a></li>
            <li><a href={href('credits')}>Credits and licences<Icon name="next" size={18} /></a></li>
          </ul>
          <p className="hint">General fitness information, not medical advice. If something hurts, stop and ask a professional.</p>
        </section>
      </div>
      {asking && <DeleteBox sessions={snap?.sessions.filter((s) => s.status === 'done').length ?? 0} example={example} onClose={() => setAsking(false)} />}
    </main>
  );
}

function DeleteBox({ sessions, example, onClose }: { sessions: number; example: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const remove = async () => {
    setBusy(true);
    if (await deleteAll()) { go('welcome'); say('Everything is deleted from this browser.'); } else onClose();
  };
  return (
    <dialog ref={ref} className="panel ask-box" onCancel={onClose} aria-labelledby="delete-title">
      <h2 id="delete-title">Delete everything?</h2>
      <p>{!example && sessions ? `Your plan and ${plural(sessions, 'workout')} will be gone from this browser.` : 'Your plan, your workouts and the example will be gone from this browser.'} This cannot be undone. The only other copy is a backup you saved yourself.</p>
      <div className="row"><button className="btn" onClick={onClose} autoFocus>Keep my data</button><button className="btn danger" disabled={busy} onClick={remove}>Delete everything</button></div>
    </dialog>
  );
}
