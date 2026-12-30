import type { SaveData } from './save';

export interface SlotInfo { id: string; name: string; savedAt: number; level: number; seed: number }
interface Row extends SlotInfo { data: SaveData }

const DB = 'arcane-factory', STORE = 'saves';
const memory = new Map<string, Row>();
let db: IDBDatabase | null = null;
/** true si el navegador no deja guardar de forma persistente. */
export let volatile = false;

export async function openStorage() {
  try {
    db = await new Promise<IDBDatabase>((ok, ko) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
      setTimeout(() => ko(new Error('timeout')), 4000);
    });
  } catch { volatile = true; }
}
const run = <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, ko) => {
  const t = db!.transaction(STORE, mode), r = f(t.objectStore(STORE));
  t.oncomplete = () => ok(r.result);
  t.onerror = t.onabort = () => ko(t.error);
});
export async function putSave(row: Row) { if (db) await run('readwrite', s => s.put(row)); else memory.set(row.id, row); }
export async function getSave(id: string): Promise<Row | undefined> { return db ? run('readonly', s => s.get(id)) as Promise<Row | undefined> : memory.get(id); }
export async function deleteSave(id: string) { if (db) await run('readwrite', s => s.delete(id)); else memory.delete(id); }
export async function listSaves(): Promise<SlotInfo[]> {
  const rows: Row[] = db ? await run('readonly', s => s.getAll()) as Row[] : [...memory.values()];
  return rows.map(({ id, name, savedAt, level, seed }) => ({ id, name, savedAt, level, seed })).sort((a, b) => b.savedAt - a.savedAt);
}
