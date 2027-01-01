import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { emptyData } from './seed';
import type { AppData } from './types';

let activeAccountId: string | null = null;

export function setStorageAccount(accountId: string | null) {
  activeAccountId = accountId;
}

function storageKey(activeAccountId: string | null) {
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

async function readRaw(key: string): Promise<string | null> {
  const db = await getSqlite();
  if (db) {
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
    return row?.value ?? null;
  }
  return AsyncStorage.getItem(key);
}

async function writeRaw(key: string, value: string): Promise<void> {
  const db = await getSqlite();
  if (db) {
    await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, value]);
    return;
  }
  await AsyncStorage.setItem(key, value);
}

export async function loadData(accountId = activeAccountId): Promise<AppData> {
  const raw = await readRaw(storageKey(accountId));
  if (raw === null) return emptyData();
  // Reads never rewrite existing records, including empty strings and old sample data.
  const parsed = JSON.parse(raw) as AppData;
  if (!Array.isArray(parsed?.deliveries) || !Array.isArray(parsed.offers) || !Array.isArray(parsed.sessions)
    || !parsed.goals || typeof parsed.goals !== 'object' || Array.isArray(parsed.goals) || parsed.sampleLoaded) {
    throw new Error('Saved data needs recovery.');
  }
  return parsed;
}

export async function saveData(data: AppData, accountId = activeAccountId): Promise<void> {
  const key = storageKey(accountId);
  const raw = JSON.stringify({ ...data, sampleLoaded: false });
  await writeRaw(key, raw);
  if (await readRaw(key) !== raw) throw new Error('Could not confirm saved earnings.');
}

export async function clearAllData(): Promise<AppData> {
  const empty = emptyData();
  await saveData(empty);
  return empty;
}
