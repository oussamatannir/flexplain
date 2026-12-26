// What `src/store/index.ts` exports. Everything stays in this browser.
import type { Settings, Snapshot } from './types.ts';

/** The example person never mixes with real data. */
export type Space = 'mine' | 'example';
export type StoreProblem = 'full' | 'blocked' | 'damaged' | 'newer-version';
export type Result<T> = { ok: true; value: T } | { ok: false; problem: StoreProblem | 'not-a-backup' | 'too-big'; text: string };

export interface Store {
  read(space: Space): Promise<Result<Snapshot | null>>;
  /** Saves the whole snapshot in one transaction. Called after every set, so a closed browser loses nothing. */
  save(space: Space, snapshot: Snapshot): Promise<Result<null>>;
  remove(space: Space): Promise<Result<null>>;
  /** Which space opens on start. */
  lastSpace(): Promise<Space | null>;
  setLastSpace(space: Space | null): Promise<void>;
  /** Backup of real data as JSON text, and the file name to offer. */
  exportBackup(): Promise<Result<{ text: string; fileName: string }>>;
  /** Checks everything before writing. A bad file changes nothing. */
  importBackup(text: string): Promise<Result<Snapshot>>;
  /** Asks the browser not to delete the data. */
  keepData(): Promise<'kept' | 'not-promised' | 'unknown'>;
  deleteEverything(): Promise<Result<null>>;
}
export const DEFAULT_SETTINGS: Settings = { motion: 'system', sound: true, lastBackupAt: null };
