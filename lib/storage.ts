import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { emptyData } from './seed';
import type { AppData } from './types';

let activeAccountId: string | null = null;

export function setStorageAccount(accountId: string | null) {
  activeAccountId = accountId;
}

function storageKey() {
  return activeAccountId ? `dashinsight.account.${activeAccountId}.v1` : 'dashinsight.account.signed-out.v1';
}

type SqliteDb = {
  execAsync: (sql: string) => Promise<void>;
  runAsync: (sql: string, params?: unknown[]) => Promise<unknown>;
  getFirstAsync: <T>(sql: string, params?: unknown[]) => Promise<T | null>;
};

let sqliteDb: SqliteDb | null = null;

async function getSqlite(): Promise<SqliteDb | null> {
  if (Platform.OS === 'web') return null;
  if (sqliteDb) return sqliteDb;
  const SQLite = await import('expo-sqlite');
  const db = await SQLite.openDatabaseAsync('dashinsight.db');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS kv (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
  sqliteDb = db as unknown as SqliteDb;
  return sqliteDb;
}

async function readRaw(): Promise<string | null> {
  const db = await getSqlite();
  if (db) {
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [storageKey()]);
    return row?.value ?? null;
  }
  return AsyncStorage.getItem(storageKey());
}

async function writeRaw(value: string): Promise<void> {
  const db = await getSqlite();
  if (db) {
    await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [storageKey(), value]);
    return;
  }
  await AsyncStorage.setItem(storageKey(), value);
}

export async function loadData(): Promise<AppData> {
  const raw = await readRaw();
  if (!raw) {
    const empty = emptyData();
    await saveData(empty);
    return empty;
  }
  try {
    const parsed = JSON.parse(raw) as AppData;
    if (parsed.sampleLoaded) {
      const empty = emptyData();
      await saveData(empty);
      return empty;
    }
    return parsed;
  } catch {
    const empty = emptyData();
    await saveData(empty);
    return empty;
  }
}

export async function saveData(data: AppData): Promise<void> {
  await writeRaw(JSON.stringify({ ...data, sampleLoaded: false }));
}

export async function clearAllData(): Promise<AppData> {
  const empty = emptyData();
  await saveData(empty);
  return empty;
}
