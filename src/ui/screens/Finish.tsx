import { useEffect, useMemo, useState } from 'react';
import { exercise } from '../../content/exercises.ts';
import type { MuscleId, Snapshot } from '../../contracts/types.ts';
import { Reasons, Title, useNow, useWide } from '../bits.tsx';
import { saveBackup } from '../backup.ts';
import { engine } from '../deps.ts';
import { amountText, big, list, plural, shortName, upperFirst, when } from '../format.ts';
import { lineOf } from '../lines.ts';
import { go, href } from '../router.ts';
import { drawCard } from '../share-card.ts';
import { bodyPicture, tintOf, useScene } from '../stage.tsx';
import { change, say } from '../state.ts';

export function Finish({ snap, id, example }: { snap: Snapshot; id: string | undefined; example: boolean }) {
  const wide = useWide();
  const now = useNow();
  const today = engine.dayOf(now);
  const session = snap.sessions.find((s) => s.id === id && s.status === 'done') ?? [...snap.sessions].reverse().find((s) => s.status === 'done');
  const sum = useMemo(() => (session ? engine.summary(snap, session, session.finishedAt ?? Date.now()) : null), [session, snap]);
  const [open, setOpen] = useState(wide ? 0 : -1);
  const [card, setCard] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const main = session?.items.find((i) => i.results.length)?.prescription.exerciseId ?? 'squat';
  // The body stands and shows every muscle that worked today, not one exercise.
  const worked = useMemo(() => (session?.items ?? []).filter((i) => i.results.length).reduce<ReturnType<typeof tintOf>>((all, i) => {
    for (const [m, v] of Object.entries(tintOf(i.prescription.exerciseId)) as [MuscleId, number][]) all[m] = Math.max(all[m] ?? 0, v);
    return all;
  }, {}), [session]);
  useScene({ tint: worked, line: exercise(main).slot, view: { across: wide ? 0.46 : 0.5, zoom: 0.92 } });

  const sessionId = session?.id;
  const unit = snap.profile.unit;
  useEffect(() => {
    if (!session || !sum) return;
    let gone = false;
    let url = '';
    // The body needs a moment to take its pose before its picture is taken.
    const t = setTimeout(async () => {
      try {
        const blob = await drawCard(session, sum, unit, await bodyPicture(1080, 1245), example);
        if (gone) return;
        url = URL.createObjectURL(blob);
        setCard({ url, file: new File([blob], `flexplain-${session.day}.png`, { type: 'image/png' }) });
      } catch { if (!gone) setFailed(true); }
    }, 1800);
    return () => { gone = true; clearTimeout(t); if (url) URL.revokeObjectURL(url); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, unit, example]);
  useEffect(() => { if (!session) go('today', true); }, [session]);
  if (!session || !sum) return null;

  const rising = sum.next.filter((n) => n.prescription.amount.from !== null && (n.prescription.amount.to ?? 0) > n.prescription.amount.from);
  const following = engine.upcoming(snap, now, 1)[0];
  const share = async () => {
    if (!card) return;
    try { await navigator.share({ files: [card.file], title: 'My workout' }); } catch (e) { if ((e as Error).name !== 'AbortError') say('Sharing did not work here. Save the picture instead.'); }
  };
  const canShare = card !== null && typeof navigator.canShare === 'function' && navigator.canShare({ files: [card.file] });
  const backup = async () => {
    const r = await saveBackup();
    say(r.text);
    if (r.ok) await change((s) => ({ ...s, settings: { ...s.settings, lastBackupAt: Date.now() } }));
  };
  const chosen = sum.next[open];
  return (
    <>
      <main className="side finish">
        <Title>{plural(sum.sets, 'set')} done in {plural(sum.minutes, 'minute')}.</Title>
        <p className="meta">{sum.lifted > 0 ? `${big(sum.lifted)} ${unit} moved in total. ` : ''}{rising.length ? `${upperFirst(list([...rising.slice(0, 2).map((n) => shortName(n.exerciseId)), ...(rising.length > 2 ? [`${rising.length - 2} more`] : [])]))} will go up.` : 'The numbers stay for now.'}</p>
        <h2 className="sub">Next time</h2>
        <ol className="lifts">
          {sum.next.map((n, i) => (
            <li key={n.exerciseId} style={{ ['--line' as string]: lineOf(n.exerciseId) }}>
              <button className="lift" aria-expanded={i === open} onClick={() => setOpen(!wide && i === open ? -1 : i)}>
                <span><b>{exercise(n.exerciseId).name}</b><small>{n.prescription.headline}</small></span>
                <span className="kg">{amountText(n.prescription).split(' ')[0]}<i>{amountText(n.prescription).split(' ').slice(1).join(' ')}</i></span>
                <span className="w">Why?</span>
              </button>
              {!wide && i === open && <div className="panel why"><Reasons p={n.prescription} today={today} /></div>}
            </li>
          ))}
        </ol>
        <div className="act">
          <a className="btn go" href={href('today')}>Done</a>
          {!example && <button className="btn" onClick={backup}>Save a backup</button>}
        </div>
        {following && <p className="fine">Next workout: {following.name}, {when(following.day, today)}.</p>}
      </main>
      <aside className="card-side">
        {wide && chosen && <div className="panel why"><Reasons p={chosen.prescription} today={today} /></div>}
        <figure className="card">
          {card ? <img src={card.url} alt={`Picture card: ${plural(sum.sets, 'set')} in ${plural(sum.minutes, 'minute')}`} /> : <div className="card-wait">{failed ? 'The picture could not be made in this browser.' : 'Drawing your card'}</div>}
          <figcaption>
            {card && <a className="btn slim" href={card.url} download={card.file.name}>Save picture</a>}
            {canShare && <button className="btn slim" onClick={share}>Share</button>}
          </figcaption>
        </figure>
      </aside>
    </>
  );
}
