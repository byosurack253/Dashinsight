import { Platform } from 'react-native';
import type { AppData } from './types';
import type { Backend } from './storageBackend';
import { createSqliteBackend, type SqliteLike } from './storageSqliteBackend';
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

let backendPromise: Promise<Backend> | null = null;

async function openNativeBackend(): Promise<Backend> {
  if (Platform.OS === 'web') {
    throw new Error('Native SQLite storage is not used on web');
  }
  const SQLite = await import('expo-sqlite');
  const db = (await SQLite.openDatabaseAsync('dashinsight.db')) as unknown as SqliteLike;
  return createSqliteBackend(db);
}

export async function getBackend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise = openNativeBackend().catch((error) => {
      backendPromise = null;
      throw error;
    });
  }
  return backendPromise;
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
