import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const SESSION_KEY = 'dashinsight.session.v1';

async function secureStore() {
  if (Platform.OS === 'web') return null;
  return import('expo-secure-store');
}

export async function readSessionRaw(): Promise<string | null> {
  const store = await secureStore();
  if (store) return store.getItemAsync(SESSION_KEY);
  return AsyncStorage.getItem(SESSION_KEY);
}

export async function writeSessionRaw(value: string): Promise<void> {
  const store = await secureStore();
  if (store) {
    await store.setItemAsync(SESSION_KEY, value);
    return;
  }
  await AsyncStorage.setItem(SESSION_KEY, value);
}

export async function clearSessionRaw(): Promise<void> {
  const store = await secureStore();
  if (store) {
    await store.deleteItemAsync(SESSION_KEY);
    return;
  }
  await AsyncStorage.removeItem(SESSION_KEY);
}
