import { store } from './deps.ts';

/** Makes the backup file and hands it to the browser's own download. */
export async function saveBackup(): Promise<{ ok: boolean; text: string }> {
  const r = await store.exportBackup().catch(() => null);
  if (!r) return { ok: false, text: 'The backup could not be made in this browser.' };
  if (!r.ok) return { ok: false, text: r.text };
  const url = URL.createObjectURL(new Blob([r.value.text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = r.value.fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return { ok: true, text: `Saved ${r.value.fileName}. Keep it somewhere outside this browser.` };
}
