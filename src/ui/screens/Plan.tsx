import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { exercise, TARGET_MUSCLES } from '../../content/exercises.ts';
import type { Day, Session, Snapshot, TargetId, WeekWork } from '../../contracts/types.ts';
import { Title, useNow, useWide } from '../bits.tsx';
import { engine } from '../deps.ts';
import { addDays, daysBetween, longDate, plural, shortDate, weekday, when } from '../format.ts';
import { lineOf } from '../lines.ts';
import { useScene } from '../stage.tsx';
import { change, say } from '../state.ts';

const PAST = 4;
interface Block { session: Session; index: number | null }

export function Plan({ snap }: { snap: Snapshot }) {
  const wide = useWide();
  const now = useNow();
  const today = engine.dayOf(now);
  useScene({ away: true, view: { across: 0.5 } });
  const weeks = engine.weeks(snap, now, PAST);
  const first = weeks[0]!.start;
  const end = addDays(weeks[weeks.length - 1]!.start, 7);
  const upcoming = engine.upcoming(snap, now, snap.profile.daysPerWeek * 4 + 1);
  const blocks: Block[] = [
    ...snap.sessions.filter((s) => s.status !== 'planned').map((session) => ({ session, index: null })),
    ...upcoming.map((session, index) => ({ session, index })),
  ].filter((b) => b.session.day >= first && b.session.day < end);
  const [picked, setPicked] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ index: number; x: number; y: number; over: Day | null } | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);

  const keyOf = (b: Block) => (b.index === null ? b.session.id : `next-${b.index}`);
  const chosen = blocks.find((b) => keyOf(b) === picked) ?? null;
  const move = async (index: number, day: Day) => {
    if (day < today || upcoming[index]?.day === day) return;
    const before = snap.moved;
    const r = engine.moveSession(snap, index, day, Date.now());
    setWarning(r.warning);
    if (r.snapshot === snap) return;
    await change((s) => engine.moveSession(s, index, day, Date.now()).snapshot);
    say(`${upcoming[index]!.name} is now on ${longDate(day)}.`, () => { setWarning(null); void change((s) => ({ ...s, moved: before })); });
  };
  const dayAt = (x: number, y: number): Day | null =>
    document.elementsFromPoint(x, y).find((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.day)?.dataset.day ?? null;
  const down = (e: PointerEvent<HTMLButtonElement>) => { from.current = { x: e.clientX, y: e.clientY }; };
  const moving = (index: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!from.current) return;
    const x = e.clientX - from.current.x;
    const y = e.clientY - from.current.y;
    if (!drag && Math.hypot(x, y) < 6) return;
    if (!drag) e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ index, x, y, over: dayAt(e.clientX, e.clientY) });
  };
  const up = (index: number) => () => {
    from.current = null;
    if (!drag) return;
    const to = drag.over;
    // The click that follows a drag must not open the details.
    setTimeout(() => setDrag(null));
    if (to) void move(index, to);
  };
  const keys = (b: Block) => (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step || b.index === null) return;
    e.preventDefault();
    void move(b.index, addDays(b.session.day, step));
  };
  const current = weeks.find((w) => w.kind === 'current');
  const next = upcoming[0];

  return (
    <main className="plan">
      <header className="plan-head">
        <Title>{next ? `${next.name} ${when(next.day, today)}.` : 'Your plan'}</Title>
        <p className="meta">{wide ? 'Drag a workout to another day, or select it and use the arrow keys.' : 'Tap a workout to move it to another day.'} A missed workout stays next in line.</p>
      </header>
      <div className="court">
        <div className="court-days" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map((n) => <span key={n}>{weekday(addDays(first, n)).slice(0, 3)}</span>)}</div>
        <ol className="weeks">
          {weeks.map((w) => (
            <li key={w.start} className="week" data-kind={w.kind} aria-label={`Week of ${shortDate(w.start)}, ${plural(w.sets, 'set')}`}>
              {[0, 1, 2, 3, 4, 5, 6].map((n) => {
                const day = addDays(w.start, n);
                return (
                  <div key={day} className="cell" data-day={day} data-today={day === today || undefined} data-gone={day < today || undefined} data-over={(drag?.over === day && day >= today) || undefined}>
                    {w.kind !== 'past' && <span className="date">{Number(day.slice(8))}</span>}
                    {blocks.filter((b) => b.session.day === day).map((b) => {
                      const key = keyOf(b);
                      const dragged = drag !== null && b.index === drag.index;
                      return (
                        <button key={key} className="block" data-status={b.session.status} aria-pressed={picked === key} data-drag={dragged || undefined}
                          style={dragged ? { transform: `translate(${drag.x}px, ${drag.y}px)` } : undefined}
                          aria-label={`${b.session.name}, ${longDate(day)}, ${b.session.status === 'done' ? 'done' : b.session.status === 'active' ? 'in progress' : 'planned'}`}
                          onClick={() => { if (!drag) { setWarning(null); setPicked(picked === key ? null : key); } }} onKeyDown={keys(b)}
                          {...(b.index === null ? {} : { onPointerDown: down, onPointerMove: moving(b.index), onPointerUp: up(b.index), onPointerCancel: () => { from.current = null; setDrag(null); } })}>
                          <span className="block-name">{b.session.name}</span>
                          <span className="stripes" aria-hidden="true">{b.session.items.map((i) => <i key={i.prescription.exerciseId} style={{ background: lineOf(i.prescription.exerciseId) }} />)}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </li>
          ))}
        </ol>
        <Band weeks={weeks} />
        <p className="hint lane-note">The painted lane is your steady range. {current && current.sets > current.band.high ? 'This week is above it. ' : ''}It never changes your plan.</p>
      </div>
      <aside className="panel plan-side" aria-live="polite">
        {warning && <p className="note strong">{warning}</p>}
        {chosen ? <Detail block={chosen} today={today} onMove={(d) => chosen.index !== null && void move(chosen.index, d)} />
          : <Overview snap={snap} wide={wide} />}
      </aside>
    </main>
  );
}

/** Weekly sets as a path running down a painted lane. Rows line up with the weeks beside it. */
function Band({ weeks }: { weeks: WeekWork[] }) {
  const top = Math.max(1, ...weeks.flatMap((w) => [w.sets, w.band.high])) * 1.12;
  const y = weeks.reduce<number[]>((a, w) => [...a, (a[a.length - 1] ?? 0) + (w.kind === 'past' ? 30 : 60)], [0]);
  const mid = (i: number) => (y[i]! + y[i + 1]!) / 2;
  const x = (n: number) => 8 + (n / top) * 184;
  const total = y[y.length - 1]!;
  const edge = (side: 'low' | 'high') => weeks.map((w, i) => `${x(w.band[side]).toFixed(1)} ${i === 0 ? 0 : i === weeks.length - 1 ? total : mid(i)}`);
  const done = weeks.filter((w) => w.kind !== 'ahead').length;
  const path = (a: number, b: number) => weeks.slice(a, b).map((w, i) => `${i ? 'L' : 'M'}${x(w.sets).toFixed(1)} ${mid(a + i)}`).join('');
  return (
    <figure className="band">
      <figcaption>Sets a week</figcaption>
      <div className="band-floor">
        <svg viewBox={`0 0 200 ${total}`} preserveAspectRatio="none" role="img" aria-label={`Sets per week: ${weeks.map((w) => `week of ${shortDate(w.start)}, ${w.sets}`).join('; ')}. The painted lane is your steady range.`}>
          <path d={`M${edge('low').join('L')}L${[...edge('high')].reverse().join('L')}Z`} fill="#ffffff1f" />
          {(['low', 'high'] as const).map((s) => <path key={s} d={`M${edge(s).join('L')}`} fill="none" stroke="#dfeee8" strokeWidth="3" vectorEffect="non-scaling-stroke" opacity=".75" />)}
          <path d={path(0, done)} fill="none" stroke="#8fd0f2" strokeWidth="6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={path(done - 1, weeks.length)} fill="none" stroke="#8fd0f2" strokeWidth="5" strokeDasharray="3 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <ul aria-hidden="true">{weeks.map((w, i) => <li key={w.start} data-kind={w.kind} style={{ top: `${(mid(i) / total) * 100}%`, left: `${x(w.sets) / 2}%` }} data-flip={x(w.sets) > 150 || undefined}>{w.sets}</li>)}</ul>
      </div>
    </figure>
  );
}

function Detail({ block, today, onMove }: { block: Block; today: Day; onMove: (d: Day) => void }) {
  const s = block.session;
  const days = Array.from({ length: 7 }, (_, n) => addDays(s.day, n - Math.min(3, Math.max(0, daysBetween(today, s.day)))));
  return (
    <>
      <h2>{s.name}</h2>
      <p className="was">{longDate(s.day)}{s.status === 'done' ? ', done' : ''}</p>
      <ul className="mini scroll">
        {s.items.map((i) => {
          const done = i.results.filter((r) => !r.finding).length;
          return <li key={i.prescription.exerciseId} style={{ ['--line' as string]: lineOf(i.prescription.exerciseId) }}>{exercise(i.prescription.exerciseId).name}<small>{plural(s.status === 'done' ? done : i.prescription.sets, 'set')}</small></li>;
        })}
      </ul>
      {block.index !== null && (
        <div className="move" role="group" aria-label={`Move ${s.name} to`}>
          <span className="hint">Move to</span>
          <div className="move-days">{days.map((d) => <button key={d} aria-pressed={d === s.day} aria-label={longDate(d)} onClick={() => onMove(d)}><small>{weekday(d).slice(0, 2)}</small>{Number(d.slice(8))}</button>)}</div>
        </div>
      )}
    </>
  );
}

function Overview({ snap, wide }: { snap: Snapshot; wide: boolean }) {
  const targets = Object.entries(snap.plan.targets) as [TargetId, { wanted: number; planned: number }][];
  const top = Math.max(1, ...targets.map(([, t]) => Math.max(t.wanted, t.planned)));
  return (
    <>
      <h2>Weekly sets per muscle</h2>
      <p className="was">The mark is the goal, the line is what your plan gives.</p>
      <ul className="targets">
        {targets.map(([id, t]) => (
          <li key={id} aria-label={`${TARGET_MUSCLES[id].name}: ${t.planned} of ${t.wanted} sets`}>
            <span>{TARGET_MUSCLES[id].name}</span>
            <span className="target-line" aria-hidden="true"><i style={{ width: `${(t.planned / top) * 100}%` }} /><b style={{ left: `${(t.wanted / top) * 100}%` }} /></span>
            <em>{Math.round(t.planned * 10) / 10}</em>
          </li>
        ))}
      </ul>
      <div className="scroll notes">
        {snap.plan.notes.slice(0, wide ? 2 : 9).map((n) => <p className="hint" key={n}>{n}</p>)}
      </div>
    </>
  );
}
