// One database in this browser. `mine` and `example` are two rows that never meet.
import { Dexie, type DexieOptions, type Table } from 'dexie';
import type { Result, Space, Store, StoreProblem } from '../contracts/store.ts';
import type { Snapshot } from '../contracts/types.ts';
import { dayOf } from '../engine/days.ts';
import { merge } from './merge.ts';
import { check, checkAgainst } from './schema.ts';

/** Version of the saved shape. To change the shape: add 1 here and one step to `STEPS`. */
export const DATA_VERSION = 1;
/** `STEPS[1]` turns version 1 into version 2, and so on. */
export type Steps = Record<number, (old: any) => unknown>;
const STEPS: Steps = {};
export const MOST_BYTES = 25 * 1024 * 1024;

interface Row { space: Space; version: number; stamp: string; snapshot: unknown }
interface Note { key: string; value: string }
class Database extends Dexie {
  declare spaces: Table<Row, string>;
  declare notes: Table<Note, string>;
  constructor(name: string, options: DexieOptions) {
    super(name, options);
    this.version(1).stores({ spaces: 'space', notes: 'key' });
  }
}

const TEXT: Record<StoreProblem | 'not-a-backup' | 'too-big', string> = {
  full: 'This browser has no room left, so the last change was not saved. Free some space and try again.',
  blocked: 'This browser did not let Flexplain use its storage. Private windows and strict settings often do this.',
  damaged: 'The saved data is damaged and cannot be read. You can bring back a backup or start again.',
  'newer-version': 'This data comes from a newer version of Flexplain. Load the page again to get that version.',
  'not-a-backup': 'This file is not a Flexplain backup. Nothing was changed.',
  'too-big': 'This file is over 25 MB, which is more than a backup can be. Nothing was changed.',
};
class Refusal extends Error {
  problem: StoreProblem | 'not-a-backup' | 'too-big';
  constructor(problem: StoreProblem | 'not-a-backup' | 'too-big', text = TEXT[problem]) {
    super(text);
    this.problem = problem;
  }
}
/** Dexie wraps the browser's own error, sometimes more than once. */
const names = (e: any, depth = 0): string[] => (e && depth < 5 ? [String(e.name), ...names(e.inner, depth + 1), ...names(e.cause, depth + 1)] : []);

export interface Options {
  name?: string;
  indexedDB?: IDBFactory;
  IDBKeyRange?: typeof globalThis.IDBKeyRange;
  now?: () => number;
  version?: number;
  steps?: Steps;
}

export function createStore({ name = 'flexplain', now = Date.now, version = DATA_VERSION, steps = STEPS, ...browser }: Options = {}): Store {
  const options = (): DexieOptions => ({
    ...(browser.indexedDB ? { indexedDB: browser.indexedDB } : {}),
    ...(browser.IDBKeyRange ? { IDBKeyRange: browser.IDBKeyRange } : {}),
  });
  let db: Database | null = null;
  /** What this tab last read or saved, and the stamp of that row. */
  const known: Record<Space, { stamp: string; snapshot: Snapshot } | null> = { mine: null, example: null };
  let line: Promise<unknown> = Promise.resolve();

  /** One thing at a time and in order. A connection the browser closed is opened again once. */
  function run<T>(work: (d: Database) => Promise<T>): Promise<Result<T>> {
    const once = async (again: boolean): Promise<Result<T>> => {
      try {
        db ??= new Database(name, options());
        return { ok: true, value: await work(db) };
      } catch (e) {
        if (e instanceof Refusal) return { ok: false, problem: e.problem, text: e.message };
        const found = names(e);
        const full = found.includes('QuotaExceededError');
        if (!full) {
          try { db?.close(); } catch { /* it was closed already */ }
          db = null;
          if (again && found.some((n) => ['DatabaseClosedError', 'InvalidStateError', 'UnknownError'].includes(n))) return once(false);
        }
        const problem = full ? 'full' : found.includes('VersionError') ? 'newer-version' : 'blocked';
        return { ok: false, problem, text: TEXT[problem] };
      }
    };
    const next = line.then(() => once(true));
    line = next;
    return next;
  }

  /** Brings older data up to date and checks it. */
  function open(data: unknown, from: unknown): Snapshot {
    if (typeof from !== 'number' || !Number.isInteger(from) || from < 1) throw new Refusal('damaged');
    if (from > version) throw new Refusal('newer-version');
    let value = data;
    try { for (let v = from; v < version; v++) value = steps[v]!(value); } catch { throw new Refusal('damaged'); }
    const snapshot = check(value);
    if (!snapshot) throw new Refusal('damaged');
    return snapshot;
  }
  const openRow = (row: Row): Snapshot =>
    known[row.space]?.stamp === row.stamp && row.version === version ? (row.snapshot as Snapshot) : open(row.snapshot, row.version);
  const stamp = () => `${now()}-${Math.random()}`;
  const gone = (space: Space) => `removed-${space}`;
  const drop = async (d: Database, space: Space) => {
    await d.spaces.delete(space);
    // Tells other open tabs that the data was removed on purpose, so they do not put it back.
    await d.notes.put({ key: gone(space), value: stamp() });
  };

  const read = (space: Space) => run(async (d) => {
    const row = await d.spaces.get(space);
    if (!row) { known[space] = null; return null; }
    const snapshot = openRow(row);
    known[space] = { stamp: row.stamp, snapshot: structuredClone(snapshot) };
    return snapshot;
  });

  return {
    read,
    save(space, snapshot) {
      // Checked at once, so later changes to the object by the caller do not slip in.
      const mine = checkAgainst(snapshot, known[space]?.snapshot.sessions ?? []);
      return run(async (d) => {
        if (!mine) throw new Refusal('damaged', 'Something in this change could not be read back later, so it was not saved. Your earlier data is still there.');
        const base = known[space];
        const mark = stamp();
        let merged = false;
        await d.transaction('rw', d.spaces, d.notes, async () => {
          const row = await d.spaces.get(space);
          let next = mine;
          if (row) {
            const theirs = openRow(row);
            // A new example person replaces an old one; real data nobody looked at yet is kept.
            merged = row.stamp !== base?.stamp && (space === 'mine' || base !== null);
            if (merged) next = merge(base?.snapshot ?? null, mine, theirs);
          } else if (base && await d.notes.get(gone(space))) {
            throw new Refusal('blocked', 'This data was deleted in another tab. Load the page again to start over.');
          }
          await d.spaces.put({ space, version, stamp: mark, snapshot: next });
          await d.notes.delete(gone(space));
        });
        // After a merge this tab still does not know the other tab's part, so the next save merges again.
        known[space] = { stamp: merged ? '' : mark, snapshot: mine };
        return null;
      });
    },
    remove: (space) => run(async (d) => {
      await d.transaction('rw', d.spaces, d.notes, () => drop(d, space));
      known[space] = null;
      return null;
    }),
    async lastSpace() {
      const r = await run((d) => d.notes.get('last-space'));
      return r.ok && (r.value?.value === 'mine' || r.value?.value === 'example') ? r.value.value : null;
    },
    async setLastSpace(space) {
      await run(async (d) => { await (space ? d.notes.put({ key: 'last-space', value: space }) : d.notes.delete('last-space')); });
    },
    async exportBackup() {
      // Does not count as a read: the caller sees text, not data to work on.
      const r = await run(async (d) => { const row = await d.spaces.get('mine'); return row ? openRow(row) : null; });
      if (!r.ok) return r;
      if (!r.value) return { ok: false, problem: 'not-a-backup', text: 'There is nothing to back up yet.' };
      const at = now();
      const text = JSON.stringify({ app: 'flexplain', kind: 'backup', version, exportedAt: at, snapshot: r.value });
      return { ok: true, value: { text, fileName: `flexplain-backup-${dayOf(at)}.json` } };
    },
    importBackup: (text) => run(async (d) => {
      if (text.length > MOST_BYTES || new TextEncoder().encode(text).length > MOST_BYTES) throw new Refusal('too-big');
      let file: any;
      try { file = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Refusal('not-a-backup'); }
      if (file === null || typeof file !== 'object' || file.app !== 'flexplain' || file.kind !== 'backup') throw new Refusal('not-a-backup');
      let snapshot: Snapshot;
      try { snapshot = open(file.snapshot, file.version); } catch (e) {
        if (e instanceof Refusal && e.problem === 'damaged') throw new Refusal('damaged', 'This backup is damaged. Nothing was changed.');
        throw e;
      }
      const mark = stamp();
      await d.transaction('rw', d.spaces, d.notes, async () => {
        const row = await d.spaces.get('mine');
        if (row && row.version > version) throw new Refusal('newer-version');
        await d.spaces.put({ space: 'mine', version, stamp: mark, snapshot });
        await d.notes.delete(gone('mine'));
      });
      known.mine = { stamp: mark, snapshot: structuredClone(snapshot) };
      return snapshot;
    }),
    async keepData() {
      try {
        const s = globalThis.navigator?.storage;
        if (!s?.persist) return 'unknown';
        return (await s.persisted?.()) || (await s.persist()) ? 'kept' : 'not-promised';
      } catch { return 'unknown'; }
    },
    deleteEverything: () => run(async (d) => {
      await d.transaction('rw', d.spaces, d.notes, async () => {
        await d.notes.clear();
        await drop(d, 'mine');
        await drop(d, 'example');
      });
      known.mine = known.example = null;
      return null;
    }),
  };
}
