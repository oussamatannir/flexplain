// One small app state. The stored snapshot is the truth: every change reads it, changes it and saves it under a lock,
// so two open tabs cannot overwrite each other's sets.
import { useSyncExternalStore } from 'react';
import type { Space, StoreProblem } from '../contracts/store.ts';
import type { Snapshot } from '../contracts/types.ts';
import { engine, store } from './deps.ts';

export interface Problem { kind: StoreProblem | 'other'; text: string }
export interface AppState {
  loaded: boolean;
  space: Space | null;
  snap: Snapshot | null;
  /** Something the browser refused. The app keeps working in memory. */
  problem: Problem | null;
  /** A short confirmation, read out by screen readers. */
  said: { text: string; undo?: () => void } | null;
}
let state: AppState = { loaded: false, space: null, snap: null, problem: null, said: null };
/** True when memory holds something the browser could not save. */
let unsaved = false;
const listeners = new Set<() => void>();
const set = (part: Partial<AppState>) => { state = { ...state, ...part }; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const getState = () => state;
export const useApp = () => useSyncExternalStore(subscribe, getState);

let sayTimer = 0;
export function say(text: string, undo?: () => void) {
  clearTimeout(sayTimer);
  set({ said: { text, undo } });
  sayTimer = window.setTimeout(() => set({ said: null }), 7000);
}
export const unsay = () => set({ said: null });
export const clearProblem = () => set({ problem: null });

const channel = 'BroadcastChannel' in window ? new BroadcastChannel('flexplain') : null;
const tellOthers = () => channel?.postMessage('changed');
channel?.addEventListener('message', () => void refresh());

const locked = <T,>(work: () => Promise<T>): Promise<T> =>
  navigator.locks ? (navigator.locks.request('flexplain', work) as Promise<T>) : work();
/** Nothing the browser throws may stop a workout. */
async function guard<T>(work: () => Promise<T>, failed: T): Promise<T> {
  try { return await work(); } catch {
    unsaved = state.snap !== null;
    set({ problem: { kind: 'other', text: 'This browser did not let Flexplain save. Keep this tab open so nothing is lost.' } });
    return failed;
  }
}

const tidy = (s: Snapshot) => engine.tidy(s, Date.now());
async function open(space: Space): Promise<Snapshot | null> {
  const r = await store.read(space);
  if (r.ok) return r.value && tidy(r.value);
  set({ problem: { kind: r.problem as StoreProblem, text: r.text } });
  return null;
}
export async function boot() {
  await guard(async () => {
    let space = await store.lastSpace();
    let snap = space ? await open(space) : null;
    if (!snap && space !== 'mine') { snap = await open('mine'); space = 'mine'; }
    set({ space: snap ? space : null, snap });
  }, undefined);
  set({ loaded: true });
}
/** The data was removed in another tab, on purpose. */
function lost() {
  set({ space: null, snap: null });
  say('Your data was removed in another tab.');
}
/** Reads again what another tab may have saved. */
export async function refresh() {
  if (unsaved || !state.loaded) return;
  await guard(async () => {
    const space = state.space ?? (await store.lastSpace());
    if (!space) return;
    const r = await store.read(space);
    if (!r.ok) return;
    if (!r.value) { if (state.snap) lost(); return; }
    const snap = tidy(r.value);
    if (JSON.stringify(snap) !== JSON.stringify(state.snap)) set({ space, snap });
  }, undefined);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });

async function write(space: Space, snap: Snapshot) {
  set({ space, snap });
  const saved = await store.save(space, snap);
  if (saved.ok) {
    // After a failed save the browser may not know either which data to open next time.
    if (unsaved) { set({ problem: null }); await store.setLastSpace(space); }
    unsaved = false;
    tellOthers();
  }
  else { unsaved = true; set({ problem: { kind: saved.problem as StoreProblem, text: saved.text } }); }
}
export const change = (edit: (s: Snapshot) => Snapshot): Promise<void> => locked(() => guard(async () => {
  const { space, snap } = state;
  if (!space || !snap) return;
  let base = snap;
  if (!unsaved) {
    const r = await store.read(space);
    if (r.ok && r.value) base = tidy(r.value);
    else if (r.ok) { lost(); return; }
    else if (r.problem === 'damaged' || r.problem === 'newer-version') { set({ problem: { kind: r.problem, text: r.text } }); return; }
  }
  await write(space, edit(base));
}, undefined));
/** Puts a whole snapshot in a space and opens it. */
export const put = (space: Space, snap: Snapshot) =>
  locked(() => guard(async () => {
    // Data that cannot be read is given up only here, when the user chose to start again.
    const old = await store.read(space);
    if (!old.ok && old.problem === 'damaged') { const gone = await store.remove(space); if (!gone.ok) { set({ problem: { kind: gone.problem as StoreProblem, text: gone.text } }); } }
    set({ problem: null });
    await write(space, snap); await store.setLastSpace(space); }, undefined));

export async function openExample() {
  try { await put('example', engine.example(Date.now())); } catch { set({ problem: { kind: 'other', text: 'The example could not be opened. You can still build your own plan.' } }); }
}
export async function switchTo(space: Space) {
  const snap = await guard(() => open(space), null);
  if (!snap) return false;
  unsaved = false;
  set({ space, snap });
  await guard(() => store.setLastSpace(space), undefined);
  return true;
}
/** Takes the example person away. Returns true when the user has data of their own to go back to. */
export async function removeExample() {
  await locked(() => guard(async () => { await store.remove('example'); }, undefined));
  unsaved = false;
  forgetTrain();
  const own = await switchTo('mine');
  if (!own) {
    set({ space: null, snap: null });
    await guard(() => store.setLastSpace(null), undefined);
  }
  tellOthers();
  return own;
}
export async function deleteAll() {
  const failed = { ok: false as const, problem: 'blocked' as const, text: 'The browser did not let Flexplain delete its data. Clear this site in your browser settings instead.' };
  const r = await locked(() => store.deleteEverything().catch(() => failed));
  if (!r.ok) { set({ problem: { kind: r.problem as StoreProblem, text: r.text } }); return false; }
  forgetTrain();
  unsaved = false;
  set({ space: null, snap: null, problem: null });
  tellOthers();
  return true;
}
export async function importText(text: string): Promise<{ ok: boolean; text: string }> {
  const r = await locked(() => store.importBackup(text));
  if (!r.ok) return { ok: false, text: r.text };
  unsaved = false;
  forgetTrain();
  set({ space: 'mine', snap: tidy(r.value), problem: null });
  await guard(() => store.setLastSpace('mine'), undefined);
  tellOthers();
  return { ok: true, text: 'Your backup is back.' };
}

// Where the user is inside one set: not training data, only what is needed to carry on after a reload.
export interface TrainNote {
  sessionId: string;
  item: number;
  phase: 'work' | 'log';
  /** When the set ended (log) or the hold started (work). */
  at: number | null;
  done: number | null;
  extraRest: number;
  restOver: boolean;
}
const KEY = 'flexplain-train';
export function loadTrain(): TrainNote | null {
  try {
    const n = JSON.parse(localStorage.getItem(KEY) ?? 'null') as TrainNote | null;
    return n && typeof n.sessionId === 'string' && Number.isInteger(n.item) ? n : null;
  } catch { return null; }
}
export function saveTrain(n: TrainNote) { try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* only a convenience */ } }
export function forgetTrain() { try { localStorage.removeItem(KEY); } catch { /* only a convenience */ } }
