import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyData } from './seed';
import type { AppData } from './types';

let activeAccountId: string | null = null;

export function setStorageAccount(accountId: string | null) {
  activeAccountId = accountId;
}

function storageKey(activeAccountId: string | null) {
  return activeAccountId ? `dashinsight.account.${activeAccountId}.v1` : 'dashinsight.account.signed-out.v1';
}

async function readRaw(key: string): Promise<string | null> {
  return AsyncStorage.getItem(key);
}

async function writeRaw(key: string, value: string): Promise<void> {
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
