import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildSampleData, emptyData } from './seed';
import type { AppData } from './types';

const STORAGE_KEY = 'dashinsight.local.v2';

async function readRaw(): Promise<string | null> {
  return AsyncStorage.getItem(STORAGE_KEY);
}

async function writeRaw(value: string): Promise<void> {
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
