import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { buildSampleData, emptyData } from './seed';
import type { AppData } from './types';

const STORAGE_KEY = 'dashinsight.local.v2';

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
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [STORAGE_KEY]);
    return row?.value ?? null;
  }
  return AsyncStorage.getItem(STORAGE_KEY);
}

async function writeRaw(value: string): Promise<void> {
  const db = await getSqlite();
  if (db) {
    await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [STORAGE_KEY, value]);
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEY, value);
}

export async function loadData(): Promise<AppData> {
  const raw = await readRaw();
  if (!raw) {
    const seeded = buildSampleData();
    await saveData(seeded);
    return seeded;
  }
  try {
    return JSON.parse(raw) as AppData;
  } catch {
    const seeded = buildSampleData();
    await saveData(seeded);
    return seeded;
  }
}

export async function saveData(data: AppData): Promise<void> {
  await writeRaw(JSON.stringify(data));
}

export async function resetToSample(): Promise<AppData> {
  const seeded = buildSampleData();
  await saveData(seeded);
  return seeded;
}

export async function clearAllData(): Promise<AppData> {
  const empty = emptyData();
  await saveData(empty);
  return empty;
}
