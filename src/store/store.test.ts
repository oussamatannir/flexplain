import { IDBFactory, IDBKeyRange, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Result, Space, Store } from '../contracts/store.ts';
import type { Session, SetResult, Snapshot } from '../contracts/types.ts';
import { engine } from '../engine/index.ts';
import { at, GYM, kg, NOTHING, person } from '../engine/testkit.ts';
import { createStore, MOST_BYTES, type Options } from './create.ts';
import { store as real } from './index.ts';

const NOW = at('2026-12-26');
const example = engine.example(NOW);
let disk: IDBFactory;
const tab = (o: Options = {}) => createStore({ indexedDB: disk, IDBKeyRange, now: () => NOW, ...o });
beforeEach(() => { disk = new IDBFactory(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function value<T>(r: Result<T>): T { if (!r.ok) throw new Error(`${r.problem}: ${r.text}`); return r.value; }
const problem = (r: Result<unknown>) => (r.ok ? 'none' : r.problem);
const get = async (s: Store, space: Space = 'mine') => value(await s.read(space))!;
/** Writes any row, as a broken disk or another version would leave it. */
async function plant(row: object) {
  value(await tab().save('mine', person()));
  await new Promise<void>((done, fail) => {
    const open = disk.open('flexplain');
    open.onsuccess = () => {
      const tx = open.result.transaction('spaces', 'readwrite');
      tx.objectStore('spaces').put(row);
      tx.oncomplete = () => { open.result.close(); done(); };
      tx.onerror = () => fail(tx.error);
    };
  });
}
const start = (s: Snapshot, id = 's1', day = '2026-03-02'): Snapshot => {
  const q = engine.upcoming(s, at(day), 1)[0]!;
  return { ...s, sessions: [...s.sessions, { ...q, id, day, status: 'active', startedAt: at(day) }] };
};
const log = (s: Snapshot, id: string, item: number, minute: number, done = 10): Snapshot => {
  const r: SetResult = { weight: kg(20), done, left: 2, at: at('2026-03-02', 13, minute) };
  return { ...s, sessions: s.sessions.map((q) => (q.id !== id ? q : { ...q, items: q.items.map((it, i) => (i === item ? { ...it, results: [...it.results, r] } : it)) })) };
};
const setsOf = (q: Session) => q.items.map((it) => it.results.length);

describe('saving and reading', () => {
  test('nothing saved reads as null', async () => { expect(value(await tab().read('mine'))).toBeNull(); });
  test('a whole person comes back the same, also in a new tab', async () => {
    value(await tab().save('mine', example));
    expect(await get(tab())).toEqual(example);
  });
  test('the two spaces never mix', async () => {
    const a = tab();
    const mine = person();
    value(await a.save('mine', mine));
    value(await a.save('example', example));
    expect(await get(a)).toEqual(mine);
    value(await a.remove('example'));
    expect(value(await a.read('example'))).toBeNull();
    expect(await get(a)).toEqual(mine);
  });
  test('saves land in the order they were asked for', async () => {
    const a = tab();
    let s = start(person());
    const waiting = [];
    for (let i = 0; i < 12; i++) { s = log(s, 's1', 0, i); waiting.push(a.save('mine', s)); }
    (await Promise.all(waiting)).forEach(value);
    expect(await get(tab())).toEqual(s);
  });
  test('changing the object after the save does not change what is saved', async () => {
    const s = structuredClone(person());
    const saving = tab().save('mine', s);
    s.plan.notes.push('later');
    value(await saving);
    expect((await get(tab())).plan.notes).not.toContain('later');
  });
  test('remembers which space opens', async () => {
    const a = tab();
    expect(await a.lastSpace()).toBeNull();
    await a.setLastSpace('example');
    expect(await tab().lastSpace()).toBe('example');
    await a.setLastSpace(null);
    expect(await a.lastSpace()).toBeNull();
  });
  test('delete everything leaves no person behind', async () => {
    const a = tab();
    value(await a.save('mine', person()));
    value(await a.save('example', example));
    await a.setLastSpace('mine');
    value(await a.deleteEverything());
    expect(value(await a.read('mine'))).toBeNull();
    expect(value(await a.read('example'))).toBeNull();
    expect(await a.lastSpace()).toBeNull();
    value(await a.save('mine', person({}, NOTHING)));
    expect(await get(a)).toEqual(person({}, NOTHING));
  });
  test('a new example replaces an old one', async () => {
    value(await tab().save('example', engine.example(at('2026-11-02'))));
    value(await tab().save('example', example));
    expect(await get(tab(), 'example')).toEqual(example);
  });
});

describe('every problem', () => {
  const quota = () => new DOMException('no room', 'QuotaExceededError');
  test('full: says so and keeps what was there', async () => {
    const a = tab();
    const before = start(person());
    value(await a.save('mine', before));
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw quota(); });
    const r = await a.save('mine', log(before, 's1', 0, 1));
    expect(problem(r)).toBe('full');
    put.mockRestore();
    expect(await get(tab())).toEqual(before);
    value(await a.save('mine', log(before, 's1', 0, 1)));
    expect(setsOf((await get(tab())).sessions[0]!)[0]).toBe(1);
  });
  test('blocked: no storage at all', async () => {
    for (const s of [real, createStore({ name: 'none' })]) {
      expect(problem(await s.read('mine'))).toBe('blocked');
      expect(problem(await s.save('mine', person()))).toBe('blocked');
      expect(problem(await s.remove('mine'))).toBe('blocked');
      expect(problem(await s.exportBackup())).toBe('blocked');
      expect(problem(await s.deleteEverything())).toBe('blocked');
      expect(await s.lastSpace()).toBeNull();
      await s.setLastSpace('mine');
    }
  });
  test('blocked: the browser refuses to open, then allows it', async () => {
    const a = tab();
    const open = vi.spyOn(disk, 'open').mockImplementation(() => { throw new DOMException('no', 'SecurityError'); });
    expect(problem(await a.read('mine'))).toBe('blocked');
    open.mockRestore();
    expect(value(await a.read('mine'))).toBeNull();
  });
  test('damaged: refuses to read or write over it, but can start again', async () => {
    const broken = [undefined, null, 'x', [], {}, { ...person(), sessions: 'none' }, { ...person(), extra: 1 },
      { ...person(), profile: { ...person().profile, daysPerWeek: 9 } }];
    for (const snapshot of broken) {
      disk = new IDBFactory();
      await plant({ space: 'mine', version: 1, stamp: 'x', snapshot });
      const a = tab();
      expect(problem(await a.read('mine'))).toBe('damaged');
      expect(problem(await a.save('mine', person()))).toBe('damaged');
      expect(problem(await a.exportBackup())).toBe('damaged');
      value(await a.remove('mine'));
      value(await a.save('mine', person()));
    }
  });
  test('damaged: something unreadable is never written', async () => {
    const a = tab();
    value(await a.save('mine', person()));
    const bad = { ...person(), moved: { 0: '2026-02-31' } };
    expect(problem(await a.save('mine', bad))).toBe('damaged');
    expect(await get(tab())).toEqual(person());
    value(await a.save('mine', example));
    const spoil = (f: (s: any) => void) => { const s = structuredClone(example); f(s); return s; };
    for (const s of [spoil((x) => { x.sessions[3].items[0].results[0].left = 9; }), spoil((x) => { x.sessions.push(x.sessions[0]); }),
      spoil((x) => { x.sessions.push({ ...x.sessions[0], name: 'Other' }); }), spoil((x) => { x.sessions[0] = null; }), null as any]) {
      expect(problem(await a.save('mine', s))).toBe('damaged');
      expect(await get(tab())).toEqual(example);
    }
  });
  test('newer version: leaves it alone', async () => {
    await plant({ space: 'mine', version: 7, stamp: 'x', snapshot: { future: true } });
    const a = tab();
    expect(problem(await a.read('mine'))).toBe('newer-version');
    expect(problem(await a.save('mine', person()))).toBe('newer-version');
    const backup = value(await (async () => { const other = createStore({ indexedDB: new IDBFactory(), IDBKeyRange }); await other.save('mine', person()); return other.exportBackup(); })());
    expect(problem(await a.importBackup(backup.text))).toBe('newer-version');
  });
  test('messages are plain', async () => {
    const r = await real.read('mine');
    expect(r.ok ? '' : r.text).toMatch(/^[A-Z][^!\u2013\u2014]+\.$/);
  });
});

describe('older data', () => {
  test('is brought up to date step by step', async () => {
    await plant({ space: 'mine', version: 1, stamp: 'x', snapshot: { ...person(), settings: { quiet: true } } });
    const steps = {
      1: (old: any) => ({ ...old, settings: { motion: 'system', sound: !old.settings.quiet } }),
      2: (old: any) => ({ ...old, settings: { ...old.settings, lastBackupAt: null } }),
    };
    const a = tab({ version: 3, steps });
    const s = await get(a);
    expect(s.settings).toEqual({ motion: 'system', sound: false, lastBackupAt: null });
    value(await a.save('mine', s));
    expect(await get(tab({ version: 3, steps }))).toEqual(s);
    expect(problem(await tab().read('mine'))).toBe('newer-version');
  });
  test('a missing or broken step reads as damaged', async () => {
    value(await tab().save('mine', person()));
    expect(problem(await tab({ version: 2, steps: {} }).read('mine'))).toBe('damaged');
    expect(problem(await tab({ version: 2, steps: { 1: () => { throw new Error('no'); } } }).read('mine'))).toBe('damaged');
  });
});

describe('browser closed in the middle', () => {
  test('a save that never finished leaves the last one whole', async () => {
    const a = tab();
    const before = log(start(person()), 's1', 0, 1);
    value(await a.save('mine', before));
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: any[]) {
      const request = put.apply(this, args as [any]);
      this.transaction.abort();
      return request;
    });
    expect((await a.save('mine', log(before, 's1', 0, 2))).ok).toBe(false);
    vi.restoreAllMocks();
    expect(await get(tab())).toEqual(before);
  });
});

describe('two tabs', () => {
  test('sets logged in both tabs are all kept', async () => {
    const [a, b] = [tab(), tab()];
    value(await a.save('mine', start(person())));
    let inA = await get(a);
    let inB = await get(b);
    inA = log(inA, 's1', 0, 1); value(await a.save('mine', inA));
    inB = log(inB, 's1', 1, 2); value(await b.save('mine', inB));
    inA = log(inA, 's1', 0, 3); value(await a.save('mine', inA));
    inB = log(inB, 's1', 1, 4); value(await b.save('mine', inB));
    expect(setsOf((await get(tab())).sessions[0]!).slice(0, 2)).toEqual([2, 2]);
  });
  test('a set taken back stays gone, a corrected one stays corrected', async () => {
    const [a, b] = [tab(), tab()];
    value(await a.save('mine', log(log(start(person()), 's1', 0, 1), 's1', 0, 2)));
    const inA = await get(a);
    const inB = await get(b);
    const edit = (s: Snapshot, f: (r: SetResult[]) => SetResult[]) => ({ ...s, sessions: s.sessions.map((q) => ({ ...q, items: q.items.map((it, i) => (i ? it : { ...it, results: f(it.results) })) })) });
    value(await a.save('mine', edit(inA, ([first]) => [{ ...first!, done: 7 }])));
    value(await b.save('mine', log(inB, 's1', 1, 5)));
    const s = (await get(tab())).sessions[0]!;
    expect(s.items[0]!.results.map((r) => r.done)).toEqual([7]);
    expect(s.items[1]!.results).toHaveLength(1);
  });
  test('settings changed in one tab survive a set logged in the other', async () => {
    const [a, b] = [tab(), tab()];
    value(await a.save('mine', start(person())));
    const inA = await get(a);
    const inB = await get(b);
    value(await a.save('mine', { ...inA, settings: { ...inA.settings, sound: false } }));
    value(await b.save('mine', log(inB, 's1', 0, 1)));
    const s = await get(tab());
    expect(s.settings.sound).toBe(false);
    expect(setsOf(s.sessions[0]!)[0]).toBe(1);
  });
  test('a session finished in one tab stays finished', async () => {
    const [a, b] = [tab(), tab()];
    value(await a.save('mine', log(start(person()), 's1', 0, 1)));
    const inA = await get(a);
    const inB = await get(b);
    value(await a.save('mine', engine.finish(inA, 's1', at('2026-03-02', 14))));
    value(await b.save('mine', log(inB, 's1', 0, 2)));
    const q = (await get(tab())).sessions[0]!;
    expect(q.status).toBe('done');
    expect(q.finishedAt).toBe(at('2026-03-02', 14));
    expect(setsOf(q)[0]).toBe(2);
  });
  test('the same number given to two different sessions loses neither', async () => {
    const [a, b] = [tab(), tab()];
    value(await a.save('mine', person()));
    const inA = await get(a);
    const inB = await get(b);
    value(await a.save('mine', log(start(inA, 's1', '2026-03-02'), 's1', 0, 1)));
    const later = log(start(inB, 's1', '2026-03-04'), 's1', 0, 2);
    value(await b.save('mine', later));
    value(await b.save('mine', log(later, 's1', 0, 3)));
    const s = await get(tab());
    expect(s.sessions.map((q) => [q.day, setsOf(q)[0]])).toEqual([['2026-03-02', 1], ['2026-03-04', 2]]);
  });
  test('data deleted in one tab does not come back from the other', async () => {
    const [a, b] = [tab(), tab()];
    value(await a.save('mine', start(person())));
    const inB = await get(b);
    value(await a.deleteEverything());
    const r = await b.save('mine', log(inB, 's1', 0, 1));
    expect(problem(r)).toBe('blocked');
    expect(value(await b.read('mine'))).toBeNull();
    value(await b.save('mine', person()));
  });
  test('data the browser threw away is written again from the open tab', async () => {
    const a = tab();
    const s = start(person());
    value(await a.save('mine', s));
    await new Promise<void>((done) => {
      const open = disk.open('flexplain');
      open.onsuccess = () => {
        const tx = open.result.transaction(['spaces', 'notes'], 'readwrite');
        tx.objectStore('spaces').clear(); tx.objectStore('notes').clear();
        tx.oncomplete = () => { open.result.close(); done(); };
      };
    });
    value(await a.save('mine', log(s, 's1', 0, 1)));
    expect(await get(tab())).toEqual(log(s, 's1', 0, 1));
  });
  test('making a backup does not count as having seen the other tab', async () => {
    const [a, b] = [tab(), tab()];
    value(await a.save('mine', start(person())));
    const inA = await get(a);
    const inB = await get(b);
    value(await b.save('mine', log(inB, 's1', 0, 1)));
    value(await a.exportBackup());
    value(await a.save('mine', log(inA, 's1', 1, 2)));
    expect(setsOf((await get(tab())).sessions[0]!).slice(0, 2)).toEqual([1, 1]);
  });
});

describe('backup', () => {
  const make = async (s: Snapshot = example) => { const o = createStore({ indexedDB: new IDBFactory(), IDBKeyRange, now: () => NOW }); value(await o.save('mine', s)); return value(await o.exportBackup()); };
  test('goes out and comes back the same', async () => {
    const { text, fileName } = await make();
    expect(fileName).toBe('flexplain-backup-2026-12-26.json');
    const a = tab();
    value(await a.save('mine', person()));
    expect(value(await a.importBackup(text))).toEqual(example);
    expect(await get(tab())).toEqual(example);
    expect(value(await tab().importBackup(`\uFEFF${text}`))).toEqual(example);
  });
  test('nothing to back up', async () => {
    const r = await tab().exportBackup();
    expect(r).toEqual({ ok: false, problem: 'not-a-backup', text: 'There is nothing to back up yet.' });
  });
  test('never contains the example person', async () => {
    const a = tab();
    value(await a.save('example', example));
    expect(problem(await a.exportBackup())).toBe('not-a-backup');
  });
  test('replaces damaged data', async () => {
    const { text } = await make();
    await plant({ space: 'mine', version: 1, stamp: 'x', snapshot: null });
    value(await tab().importBackup(text));
    expect(await get(tab())).toEqual(example);
  });
  test('a bad file changes nothing', async () => {
    const good = JSON.parse((await make()).text);
    const change = (f: (x: any) => void) => { const x = structuredClone(good); f(x); return JSON.stringify(x); };
    const files: [string, string][] = [
      ['', 'not-a-backup'], ['hello', 'not-a-backup'], ['null', 'not-a-backup'], ['[]', 'not-a-backup'], ['{}', 'not-a-backup'], ['3', 'not-a-backup'],
      ['<script>alert(1)</script>', 'not-a-backup'],
      [JSON.stringify(good).slice(0, -40), 'not-a-backup'],
      ['['.repeat(2_000_000), 'not-a-backup'],
      [`{"app":"flexplain","kind":"backup","version":1,"snapshot":${'['.repeat(100_000)}${']'.repeat(100_000)}}`, 'damaged'],
      [change((x) => { x.app = 'other'; }), 'not-a-backup'],
      [change((x) => { x.version = 2; }), 'newer-version'],
      [change((x) => { x.version = 0; }), 'damaged'],
      [change((x) => { x.version = '1'; }), 'damaged'],
      [change((x) => { delete x.version; }), 'damaged'],
      [change((x) => { delete x.snapshot; }), 'damaged'],
      [change((x) => { x.snapshot.extra = true; }), 'damaged'],
      [change((x) => { x.snapshot.plan.templates = []; }), 'damaged'],
      [change((x) => { x.snapshot.plan.templates[0].exercises[0].id = 'burpee'; }), 'damaged'],
      [change((x) => { x.snapshot.sessions[0].id = x.snapshot.sessions[1].id; }), 'damaged'],
      [change((x) => { x.snapshot.sessions[0].day = '2026-13-01'; }), 'damaged'],
      [change((x) => { x.snapshot.sessions[0].items[0].results[0].done = -1; }), 'damaged'],
      [change((x) => { x.snapshot.sessions[0].items[0].results[0].done = 1e300; }), 'damaged'],
      [change((x) => { x.snapshot.sessions[0].items[0].prescription.headline = 'x'.repeat(100_000); }), 'damaged'],
      [change((x) => { x.snapshot.profile.known.burpee = { value: 1, unit: 'kg' }; }), 'damaged'],
      [change((x) => { x.snapshot.equipment.dumbbells = Array(5000).fill({ weight: { value: 1, unit: 'kg' }, count: 1 }); }), 'damaged'],
      [change((x) => { x.snapshot.moved = { 'constructor': '2026-01-01' }; }), 'damaged'],
      [' '.repeat(MOST_BYTES) + JSON.stringify(good), 'too-big'],
      ['\u20ac'.repeat(MOST_BYTES / 2), 'too-big'],
    ];
    const a = tab();
    const before = start(person());
    value(await a.save('mine', before));
    for (const [text, expected] of files) {
      const r = await a.importBackup(text);
      expect([text.slice(0, 80), problem(r)]).toEqual([text.slice(0, 80), expected]);
      expect(await get(a)).toEqual(before);
    }
  }, 30_000);
  test('hidden prototype keys are refused or left out', async () => {
    const good = (await make()).text;
    const evil = '"__proto__":{"polluted":1}';
    for (const text of [good.replace('"moved":{', `"moved":{${evil}`), good.replace('"known":{', `"known":{${evil},`),
      good.replace('"profile":{', `"profile":{${evil},`), good.replace('"snapshot":{', `"snapshot":{${evil},`), good.replace('{', `{${evil},`)]) {
      expect(text).not.toBe(good);
      const r = await tab().importBackup(text);
      if (r.ok) { expect(r.value).toEqual(example); expect((r.value.moved as any).polluted).toBeUndefined(); expect(JSON.stringify(r.value)).not.toContain('polluted'); }
      else expect(r.problem).toBe('damaged');
      expect(({} as any).polluted).toBeUndefined();
    }
  });
  test('from an older version is brought up to date', async () => {
    const { text } = await make(person());
    const s = value(await tab({ version: 2, steps: { 1: (old: any) => ({ ...old, plan: { ...old.plan, notes: ['Moved on.'] } }) } }).importBackup(text));
    expect(s.plan.notes).toEqual(['Moved on.']);
  });
});

describe('asking the browser to keep the data', () => {
  const answer = (persisted: unknown, persist: unknown) => vi.stubGlobal('navigator', { storage: { persisted, persist } });
  test('kept, not promised or unknown', async () => {
    answer(async () => true, async () => false); expect(await tab().keepData()).toBe('kept');
    answer(async () => false, async () => true); expect(await tab().keepData()).toBe('kept');
    answer(async () => false, async () => false); expect(await tab().keepData()).toBe('not-promised');
    answer(undefined, undefined); expect(await tab().keepData()).toBe('unknown');
    answer(async () => { throw new Error('no'); }, async () => true); expect(await tab().keepData()).toBe('unknown');
    vi.stubGlobal('navigator', undefined); expect(await tab().keepData()).toBe('unknown');
  });
});

test('everything the engine makes can be saved', async () => {
  const a = tab();
  for (const s of [person(), person({}, NOTHING), person({ unit: 'lb', goal: 'strength' }, GYM), example]) {
    const planned = engine.upcoming(s, NOW, 1)[0]!;
    const rebuilt = engine.rebuild(s, planned, { kind: 'time', minutes: 20 }, NOW);
    const changed = { ...planned, before: planned.items, items: rebuilt.items, carryBefore: s.carry, day: '2026-12-26' };
    for (const x of [s, { ...s, carry: rebuilt.carry, sessions: [...s.sessions, changed] }]) {
      value(await a.save('mine', x));
      expect((await get(tab())).sessions.at(-1)).toEqual(x.sessions.at(-1));
    }
    value(await a.remove('mine'));
  }
});
