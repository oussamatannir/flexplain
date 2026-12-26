// One hall for the whole app. Screens say what the body should do; the stage itself is never rebuilt on navigation.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { exercise, MUSCLE_NAMES } from '../content/exercises.ts';
import { LINE_COLOURS, stillOf, type Body3d, type PlayOptions, type Stage, type View } from '../contracts/body3d.ts';
import type { Equipment, ExerciseId, MuscleId, Slot, Weight } from '../contracts/types.ts';
import { asset } from './content.ts';
import { engine } from './deps.ts';
import { COURT, COURT_FAR, FEET, FLOOR, SLOT_LINE } from './floor.ts';

export interface Scene {
  play: ExerciseId | null;
  /** What is on the bar, for barbell moves. */
  plates: PlayOptions['plates'];
  tint: Partial<Record<MuscleId, number>>;
  line: Slot | null;
  view: View;
  pick: ((id: MuscleId | null) => void) | null;
  /** Muscle that gets a name label on the body. */
  label: MuscleId | null;
  /** The screen has its own floor: the body rests. */
  away: boolean;
}
const EMPTY: Scene = { play: null, plates: 'big', tint: {}, line: null, view: {}, pick: null, label: null, away: false };
let scene = EMPTY;
const watchers = new Set<() => void>();
const keep = <T,>(old: T, now: T) => (JSON.stringify(old) === JSON.stringify(now) ? old : now);
const setScene = (s: Scene) => {
  // Unchanged parts keep their identity, so a new colour does not undo a turn the user made by hand.
  scene = { ...s, tint: keep(scene.tint, s.tint), view: keep(scene.view, s.view) };
  watchers.forEach((f) => f());
};
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };

/** Says what the hall shows. The values stay until another screen says something else. */
export function useScene(part: Partial<Scene>) {
  const key = JSON.stringify(part);
  const pick = part.pick ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setScene({ ...EMPTY, ...(JSON.parse(key) as Partial<Scene>), pick }); }, [key, pick]);
}

/** Muscles of one move: main ones strong, helpers light. */
export const tintOf = (id: ExerciseId): Scene['tint'] => {
  const e = exercise(id);
  return Object.fromEntries([...e.help.map((m) => [m, 0.45]), ...e.main.map((m) => [m, 1])]) as Scene['tint'];
};
/** The bar in the hall looks like the bar the user loads. */
export const platesOn = (id: ExerciseId, weight: Weight | null | undefined, equipment: Equipment): Scene['plates'] => {
  if (exercise(id).load !== 'barbell' || !weight) return 'big';
  const side = engine.platesFor(weight, equipment);
  if (!side) return 'big';
  const heaviest = side[0];
  if (!heaviest) return 'none';
  return heaviest.value < (heaviest.unit === 'kg' ? 15 : 35) ? 'small' : 'big';
};
/** The slow lowering chin-up has no demonstration of its own; the chin-up shows the same way down. */
const actedAs = (id: ExerciseId | null): ExerciseId | null => (id === 'slow-lowering-chin-up' ? 'chin-up' : id);
const BACK: ReadonlySet<MuscleId> = new Set(['traps', 'lats', 'upper_back', 'lower_back', 'glutes', 'hamstrings', 'calves', 'triceps']);
/** Turn from which a muscle can be seen. */
export const facing = (m: MuscleId) => (BACK.has(m) ? 160 : -12);

let live: Stage | null = null;
let ready: readonly ExerciseId[] | null = null;
const readyWatchers = new Set<() => void>();
/** Moves that have a checked 3D demonstration; null while unknown. */
export const useReadyMoves = () => useSyncExternalStore((f) => { readyWatchers.add(f); return () => { readyWatchers.delete(f); }; }, () => ready);
/** Picture of the body for the share card, or null when there is no 3D. */
export const bodyPicture = (w: number, h: number): Promise<Blob | null> => live ? live.snapshot(w, h).catch(() => null) : Promise.resolve(null);

const modules = import.meta.glob<Body3d>('../body3d/index.ts');
const load = async (): Promise<Body3d> => {
  const get = modules['../body3d/index.ts'];
  if (!get) throw new Error('no 3D part');
  return get();
};

export function Hall({ body, calm }: { body: 'male' | 'female'; calm: boolean }) {
  const s = useSyncExternalStore(watch, () => scene);
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [lost, setLost] = useState(false);
  const [none, setNone] = useState(false);
  const [noStill, setNoStill] = useState<ExerciseId | null>(null);

  useEffect(() => {
    let gone = false;
    let made: Stage | null = null;
    (async () => {
      try {
        const m = await load();
        ready = m.readyMoves;
        readyWatchers.forEach((f) => f());
        if (gone || !canvas.current) return;
        if (!m.supported()) { setNone(true); return; }
        made = await m.createStage(canvas.current, { body, reducedMotion: calm, scene: 'hall' });
        if (gone) made.dispose(); else { live = made; setStage(made); }
      } catch { if (!gone) setNone(true); /* the drawing and the still pictures take over */ }
    })();
    return () => { gone = true; if (live === made) live = null; made?.dispose(); setStage(null); };
  }, [body, calm]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const down = (e: Event) => { e.preventDefault(); setLost(true); };
    const up = () => setLost(false);
    c.addEventListener('webglcontextlost', down);
    c.addEventListener('webglcontextrestored', up);
    return () => { c.removeEventListener('webglcontextlost', down); c.removeEventListener('webglcontextrestored', up); };
  }, [body, calm]);

  // A move without a checked demonstration is not acted out: the body stands and shows the muscles.
  const act = actedAs(s.play);
  useEffect(() => { stage?.play(act && ready?.includes(act) ? act : null, { plates: s.plates }); }, [stage, act, s.plates]);
  useEffect(() => { stage?.tint(s.tint); }, [stage, s.tint]);
  useEffect(() => { stage?.line(s.line); }, [stage, s.line]);
  useEffect(() => { stage?.view({ across: 0.5, zoom: 1, ...s.view }); }, [stage, s.view]);
  useEffect(() => { stage?.onPick(s.pick); }, [stage, s.pick]);
  useEffect(() => { stage?.pause(s.away); }, [stage, s.away]);

  useEffect(() => {
    if (!stage || !s.label) return;
    const id = s.label;
    let frame = 0;
    const follow = () => {
      const at = stage.where(id);
      const el = label.current;
      if (el) {
        el.style.opacity = at ? '1' : '0';
        if (at) el.style.transform = `translate(${at.x}px, ${at.y}px)`;
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [stage, s.label]);

  const has3d = stage !== null && !lost;
  const across = s.view.across ?? 0.5;
  return (
    <div className="hall" data-away={s.away || undefined} data-live={has3d || undefined}>
      <svg className="floor" viewBox={`0 0 ${FLOOR.width} ${FLOOR.height}`} style={{ left: `${across * 100}%` }} aria-hidden="true">
        {COURT_FAR.map((d) => <path key={d} d={d} fill="#8fd0f2" opacity=".32" />)}
        {COURT.map((d) => <path key={d} d={d} fill="#dfeee8" opacity=".4" />)}
        {s.line && <path key={s.line} className="lit" d={SLOT_LINE[s.line]} fill={LINE_COLOURS[s.line]} />}
      </svg>
      {!has3d && act && noStill !== act && (
        <img key={act} className="still" src={asset(stillOf(act))} alt="" onError={() => setNoStill(act)}
          style={{ left: `${across * 100}%`, bottom: `${(1 - FEET) * 100 - 4}%` }} />
      )}
      {none && !s.play && !s.away && <p className="no-body" style={{ left: `${across * 100}%` }}>This browser cannot show the 3D body. The list says the same in words.</p>}
      <canvas ref={canvas} key={`${body}${calm}`} role="img"
        aria-label={s.play ? `3D body doing the ${exercise(s.play).name.toLowerCase()}. Drag to turn it.` : '3D body. Drag to turn it.'} />
      {has3d && s.label && <div className="tag" ref={label}><span>{MUSCLE_NAMES[s.label]}</span></div>}
    </div>
  );
}
