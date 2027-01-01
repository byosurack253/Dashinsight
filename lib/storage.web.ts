import type { AppData } from './types';
import type { Backend } from './storageBackend';
import { createIdbBackend } from './storageIdbBackend';
import {
  commitAccount,
  createEmptyAccount,
  exportAccount,
  loadAccount,
  previewLegacyRecord,
  restoreAccount,
  type Read,
} from './storageService';

export type { Read };
export { previewLegacyRecord };

let backend: Backend | null = null;

export async function getBackend(): Promise<Backend> {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB unavailable');
  }
  if (!backend) backend = createIdbBackend();
  return backend;
}

async function withBackend<T>(fn: (db: Backend) => Promise<T>): Promise<T> {
  return fn(await getBackend());
}

export async function loadAccountData(accountId: string): Promise<Read> {
  try {
    return await withBackend((db) => loadAccount(db, accountId));
  } catch (error) {
    return { status: 'unavailable', error };
  }
}

export async function createAccountData(accountId: string, current: () => boolean, data?: AppData): Promise<string> {
  return withBackend((db) =>
    data
      ? commitAccount(db, accountId, current, { kind: 'create', data })
      : createEmptyAccount(db, accountId, current),
  );
}

export async function updateAccountData(
  accountId: string,
  current: () => boolean,
  apply: (latest: AppData) => AppData,
): Promise<string> {
  return withBackend((db) => commitAccount(db, accountId, current, { kind: 'update', apply }));
}

export async function migrateAccountData(
  accountId: string,
  current: () => boolean,
  expectedRaw: string,
): Promise<string> {
  return withBackend((db) => commitAccount(db, accountId, current, { kind: 'migrate', expectedRaw, confirmed: true }));
}

export async function recoverAccountData(
  accountId: string,
  current: () => boolean,
  expectedRaw: string,
  data: AppData,
): Promise<string> {
  return withBackend((db) =>
    commitAccount(db, accountId, current, { kind: 'recover', expectedRaw, data, confirmed: true }),
  );
}

export async function exportAccountData(accountId: string): Promise<Record<string, string>> {
  return withBackend((db) => exportAccount(db, accountId));
}

export async function restoreAccountData(
  accountId: string,
  dump: Record<string, string>,
  current: () => boolean,
): Promise<void> {
  return withBackend((db) => restoreAccount(db, accountId, dump, current));
}
