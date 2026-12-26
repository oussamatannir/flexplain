// Small shared pieces: icons, the painted line that carries reasons, plates, pickers.
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { exercise } from '../content/exercises.ts';
import type { Equipment, ExerciseId, Prescription, SessionItem, Weight } from '../contracts/types.ts';
import { engine } from './deps.ts';
import { amountText, ago, num, plural, signed, weight } from './format.ts';
import { lineOf } from './lines.ts';

const query = (q: string) => () => {
  const m = matchMedia(q);
  return useSyncExternalStore((f) => { m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => m.matches);
};
export const useWide = query('(min-width: 821px)');
/** Squarish windows, such as a tablet on its side: less room between the text and the card. */
export const useTight = query('(min-width: 821px) and (max-width: 1240px) and (max-aspect-ratio: 3/2)');
export const useLow = query('(min-width: 821px) and (max-height: 700px)');
export const useSystemCalm = query('(prefers-reduced-motion: reduce)');
/** The clock, moving once every `ms` and whenever the tab comes back. */
export function useNow(ms = 60_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [ms]);
  return now;
}

const ICONS = {
  gear: 'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4ZM19.4 13.5l1.7 1.3-1.8 3.1-2-.8a7.6 7.6 0 0 1-2.5 1.5l-.3 2.1h-3.6l-.3-2.1a7.6 7.6 0 0 1-2.5-1.5l-2 .8-1.8-3.1 1.7-1.3a7.7 7.7 0 0 1 0-3L4.3 9.2l1.8-3.1 2 .8a7.6 7.6 0 0 1 2.5-1.5l.3-2.1h3.6l.3 2.1a7.6 7.6 0 0 1 2.5 1.5l2-.8 1.8 3.1-1.7 1.3a7.7 7.7 0 0 1 0 3Z',
  close: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5', turn: 'M4 12a8 4 0 1 1 8 4M12 16l3-3M12 16l3 3',
} as const;
export const Icon = ({ name, size = 22 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

/** Moves focus to the title when a screen opens, so keyboard and screen reader users start in the right place. */
export function Title({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <h1 ref={ref} tabIndex={-1} className={className}>{children}</h1>;
}

/** A choice between a few answers, drawn as one painted strip. Real radio buttons underneath. */
export function Choice<T extends string | number>({ label, value, options, onChange, hideLabel, className = '' }: {
  label: string; value: T | null; options: readonly { value: T; text: string; note?: string }[]; onChange: (v: T) => void; hideLabel?: boolean; className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={`choice ${className}`}>
      <legend className={hideLabel ? 'sr' : ''}>{label}</legend>
      <div className="strip">
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span><b>{o.text}</b>{o.note && <small>{o.note}</small>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function Switch({ label, note, on, onChange }: { label: string; note?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="switch">
      <span><b>{label}</b>{note && <small>{note}</small>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
export function Stepper({ label, value, min, max, step = 1, onChange, show = String }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; show?: (n: number) => string;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}><Icon name="minus" /></button>
      <output aria-live="polite">{show(value)}</output>
      <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}><Icon name="plus" /></button>
    </div>
  );
}

/** The signature of the app: last time, every reason, and today, as marks along a painted line. */
export function ReasonLine({ p, width = 322 }: { p: Prescription; width?: number }) {
  const run = useRef<SVGPathElement>(null);
  const { from, to, unit } = p.amount;
  const colour = lineOf(p.exerciseId);
  const steps: number[] = [];
  if (from !== null && to !== null) {
    steps.push(from);
    for (const r of p.reasons) if (r.delta) steps.push(Math.round((steps[steps.length - 1]! + r.delta) * 100) / 100);
  }
  const key = `${p.exerciseId}${steps.join()}`;
  useLayoutEffect(() => {
    if (steps.length < 2 || document.documentElement.dataset.motion === 'calm') return;
    const a = run.current?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
    return () => a?.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!steps.length) return null;
  const lo = Math.min(...steps);
  const hi = Math.max(...steps);
  const x = (v: number) => (hi === lo ? width / 2 : 24 + ((v - lo) / (hi - lo)) * (width - 48));
  const last = steps.length - 1;
  const end = steps[last]!;
  const anchor = (v: number) => (x(v) < 40 ? 'start' : x(v) > width - 40 ? 'end' : 'middle');
  const seen: number[] = [];
  return (
    <svg className="reason-line" viewBox={`0 0 ${width} 84`} role="img" aria-label={steps.length > 1 ? `From ${num(from!)} to ${num(end)} ${unit}` : `Stays at ${num(end)} ${unit}`}>
      <path d={`M0 48H${width}`} stroke="#ffffff33" strokeWidth="5" />
      {last > 0 && <path ref={run} d={`M${x(steps[0]!)} 48H${x(end)}`} pathLength={1} strokeDasharray="1" stroke={colour} strokeWidth="7" />}
      {steps.map((v, i) => {
        if (i === last) return null;
        const at = x(v);
        const room = seen.every((o) => Math.abs(o - at) > 38);
        if (room) seen.push(at);
        return <g key={i}><path d={`M${at} 38V58`} stroke="#b7d3cb" strokeWidth="4" />{room && <text x={at} y="80" textAnchor={anchor(v)} className="step">{num(v)}</text>}</g>;
      })}
      <path d={`M${x(end)} 31V65`} stroke={colour} strokeWidth="7" />
      <text x={x(end)} y="22" textAnchor={anchor(end)} className="end">{num(end)} {unit}</text>
    </svg>
  );
}

/** All reasons behind one number. */
export function Reasons({ p, today }: { p: Prescription; today: string }) {
  const { from, unit } = p.amount;
  return (
    <>
      <h2>{p.headline}</h2>
      {p.last && from !== null && <p className="was">{p.last === today ? 'Today' : `Last time, ${ago(p.last, today)}`}: {num(from)} {unit}</p>}
      <ReasonLine p={p} />
      <dl className="reasons">
        {p.reasons.map((r, i) => (
          <div key={i}>
            <dt>{r.title}</dt>
            {(from !== null || r.delta !== 0) && <dd className="delta">{signed(r.delta, unit)}</dd>}
            <dd>{r.detail}</dd>
          </div>
        ))}
        {!p.reasons.length && <div><dt>{amountText(p)}</dt><dd>This is where your plan starts.</dd></div>}
      </dl>
    </>
  );
}

/** Lets the user pick another weight, but only one they can make. */
export function WeightPicker({ id, equipment, value, suggested, onPick, onClose }: {
  id: ExerciseId; equipment: Equipment; value: Weight; suggested: Weight | null; onPick: (w: Weight | undefined) => void; onClose: () => void;
}) {
  const options = engine.weightsFor(id, equipment);
  const start = Math.max(0, options.findIndex((w) => w.value === value.value && w.unit === value.unit));
  const [at, setAt] = useState(start);
  const now = options[at] ?? value;
  const plates = engine.platesFor(now, equipment);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <form className="picker" onSubmit={(e) => { e.preventDefault(); onPick(suggested && now.value === suggested.value && now.unit === suggested.unit ? undefined : now); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div className="picker-now">
        <button type="button" className="round" aria-label="Lighter" disabled={at <= 0} onClick={() => setAt(at - 1)}><Icon name="minus" /></button>
        <output><b>{num(now.value)}</b> {now.unit}</output>
        <button type="button" className="round" aria-label="Heavier" disabled={at >= options.length - 1} onClick={() => setAt(at + 1)}><Icon name="plus" /></button>
      </div>
      <input ref={first} type="range" min={0} max={Math.max(0, options.length - 1)} value={at} aria-label={`Weight for ${exercise(id).name}`} aria-valuetext={weight(now)}
        onChange={(e) => setAt(Number(e.target.value))} style={{ ['--line' as string]: lineOf(id) }} />
      <p className="hint">{plates && exercise(id).load === 'barbell' ? plateText(plates) : `Only weights you own are shown: ${plural(options.length, 'choice')}.`}</p>
      <div className="row">
        <button className="btn go small">Use {weight(now)}</button>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}
export const plateText = (plates: Weight[]) => (plates.length ? `Each side of the bar: ${plates.map((p) => num(p.value)).join(' + ')} ${plates[0]!.unit}` : 'Just the bar, no plates');

/** One side of the bar, drawn to scale by weight. */
export function Plates({ plates }: { plates: Weight[] }) {
  const top = Math.max(...plates.map((p) => p.value), 1);
  let x = 34;
  return (
    <svg className="plates" viewBox={`0 0 ${Math.max(150, 60 + plates.length * 17)} 64`} role="img" aria-label={plateText(plates)}>
      <path d={`M0 32H${54 + plates.length * 17}`} stroke="#b7d3cb" strokeWidth="6" />
      <path d="M28 20V44" stroke="#b7d3cb" strokeWidth="6" />
      {plates.map((p, i) => {
        const h = 22 + 40 * Math.sqrt(p.value / top);
        const el = <rect key={i} x={x} y={32 - h / 2} width={p.value / top > 0.4 ? 13 : 8} height={h} rx="3" fill="#f3f8f4" />;
        x += p.value / top > 0.4 ? 16 : 11;
        return el;
      })}
    </svg>
  );
}

/** Sets of one exercise as marks on its line. */
export function SetMarks({ item, current, seconds }: { item: SessionItem; current: number | null; seconds: boolean }) {
  const done = item.results.filter((r) => !r.finding);
  const total = Math.max(item.prescription.sets, done.length);
  const colour = lineOf(item.prescription.exerciseId);
  const w = 100 / total;
  return (
    <ol className="set-marks" style={{ ['--line' as string]: colour, ['--done' as string]: `${Math.min(1, done.length / total) * 100}%` }} aria-label={`${done.length} of ${total} sets done`}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} data-state={done[i] ? 'done' : i + 1 === current ? 'now' : 'next'} style={{ width: `${w}%` }}>
          <span>{done[i] ? `${done[i].done}${seconds ? ' s' : ''}` : i + 1 === current ? 'now' : ''}</span>
        </li>
      ))}
    </ol>
  );
}
