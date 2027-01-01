import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyData } from './seed';
import type { AppData } from './types';

let activeAccountId: string | null = null;

export function setStorageAccount(accountId: string | null) {
  activeAccountId = accountId;
}

function storageKey() {
  return activeAccountId ? `dashinsight.account.${activeAccountId}.v1` : 'dashinsight.account.signed-out.v1';
}

async function readRaw(): Promise<string | null> {
  return AsyncStorage.getItem(storageKey());
}

async function writeRaw(value: string): Promise<void> {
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
