import type { Backend, Tx } from './storageBackend';

const DB_NAME = 'dashinsight-kv';
const STORE = 'kv';
const IMPORT_FLAG = 'dashinsight.idb.imported.v1';

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'));
  });
}

function wrapStore(store: IDBObjectStore): Tx {
  return {
    async readRaw(key) {
      const value = await requestToPromise(store.get(key));
      return typeof value === 'string' ? value : value == null ? null : String(value);
    },
    async put(key, raw) {
      await requestToPromise(store.put(raw, key));
    },
    async keys(prefix) {
      const keys = await requestToPromise(store.getAllKeys());
      return keys.map(String).filter((key) => key.startsWith(prefix));
    },
    async remove(key) {
      await requestToPromise(store.delete(key));
    },
  };
}

async function withStore<T>(mode: IDBTransactionMode, fn: (tx: Tx, store: IDBObjectStore) => Promise<T>): Promise<T> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, mode);
    const store = transaction.objectStore(STORE);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
      transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    });
    try {
      const result = await fn(wrapStore(store), store);
      await done;
      return result;
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        // Transaction may already be finished.
      }
      await done.catch(() => undefined);
      throw error;
    }
  } finally {
    db.close();
  }
}

function readLegacyBrowserKeys(): [string, string][] {
  if (typeof localStorage === 'undefined') return [];
  const entries: [string, string][] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith('dashinsight.account.')) continue;
    const value = localStorage.getItem(key);
    if (value !== null) entries.push([key, value]);
  }
  return entries;
}

async function importLegacyOnce(): Promise<void> {
  await withStore('readwrite', async (tx) => {
    const imported = await tx.readRaw(IMPORT_FLAG);
    if (imported !== null) return;
    const existing = await tx.keys('dashinsight.account.');
    if (existing.length === 0) {
      for (const [key, raw] of readLegacyBrowserKeys()) {
        if ((await tx.readRaw(key)) === null) await tx.put(key, raw);
        if ((await tx.readRaw(key)) !== raw) throw new Error('Legacy import mismatch');
      }
    }
    await tx.put(IMPORT_FLAG, '1');
    if ((await tx.readRaw(IMPORT_FLAG)) !== '1') throw new Error('Legacy import flag mismatch');
  });
}

let ready: Promise<void> | null = null;

async function ensureReady(): Promise<void> {
  if (!ready) {
    ready = importLegacyOnce().catch((error) => {
      ready = null;
      throw error;
    });
  }
  await ready;
}

export function createIdbBackend(): Backend {
  return {
    async readRaw(key) {
      await ensureReady();
      return withStore('readonly', (tx) => tx.readRaw(key));
    },
    async transact(_key, fn) {
      await ensureReady();
      return withStore('readwrite', (tx) => fn(tx));
    },
  };
}

export function resetIdbBackendForTests(): void {
  ready = null;
}
