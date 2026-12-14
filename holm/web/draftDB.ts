// Browser-only recovery journal. Nothing here can write the committed localStorage session.
export interface DraftRef { writer: string; id: string; generation: number }
export interface DraftInfo extends DraftRef { title: string; updated: number }
export interface Draft extends DraftInfo { body: string }
const dbName = 'dillinger-holm-drafts';
const table = 'drafts';
const MAX_ROWS = 32;
const MAX_TEXT_BYTES = 1024 * 1024;
let connection: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(table, { keyPath: ['writer', 'id'] });
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error('Close other tabs and retry the journal.')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => { db.close(); connection = undefined; };
      db.onclose = () => { connection = undefined; };
      resolve(db);
    };
  }).catch((err: unknown) => { connection = undefined; throw err; });
  return connection;
}
function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
}
async function transaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>): Promise<T> {
  const db = await open();
  const tx = db.transaction(table, mode);
  const completed = new Promise<void>((ok, fail) => { tx.oncomplete = () => ok(); tx.onabort = () => fail(tx.error ?? new Error('Journal transaction aborted')); });
  const operation = async () => {
    try { return await work(tx.objectStore(table)); }
    catch (error) { try { tx.abort(); } catch { /* Already aborted by IndexedDB. */ } throw error; }
  };
  const [value] = await Promise.all([operation(), completed]);
  return value;
}
export async function putDraft(draft: Draft): Promise<void> {
  if (new Blob([draft.title, draft.body]).size > MAX_TEXT_BYTES) throw new RangeError('Draft exceeds the 1 MiB recovery limit.');
  await transaction('readwrite', async store => {
    if (!await result(store.getKey([draft.writer, draft.id])) && await result(store.count()) >= MAX_ROWS) throw new RangeError('Recovery journal is full (32 drafts). Save existing recovery copies first.');
    await result(store.put(draft));
  });
}
export async function listDrafts(): Promise<DraftInfo[]> {
  return transaction('readonly', store => new Promise((ok, fail) => {
    const list: DraftInfo[] = [], cursor = store.openCursor();
    cursor.onerror = () => fail(cursor.error);
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) { ok(list.sort((a,b) => b.updated - a.updated)); return; }
      const {writer, id, generation, title, updated, body} = row.value as Draft;
      if (typeof writer !== 'string' || typeof id !== 'string' || typeof title !== 'string' || typeof body !== 'string' || !Number.isSafeInteger(generation) || !Number.isFinite(updated)) {
        fail(new Error('Invalid draft data')); return;
      }
      list.push({writer,id,generation,title,updated}); row.continue();
    };
  }));
}
export async function readDraft(ref: DraftRef): Promise<Draft | undefined> {
  return transaction('readonly', async store => {
    const row: Draft | undefined = await result(store.get([ref.writer,ref.id]));
    return row?.generation === ref.generation ? row : undefined;
  });
}
export async function clearCommitted(refs: DraftRef[]): Promise<void> {
  await transaction('readwrite', async store => {
    for (const {writer,id,generation} of refs) {
      const key = [writer,id];
      const row: Draft | undefined = await result(store.get(key));
      if (row && row.generation <= generation) await result(store.delete(key));
    }
  });
}
