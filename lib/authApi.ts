import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { readSessionRaw } from './sessionStore';

function publicOrigin(): string {
  const configured = Constants.expoConfig?.extra?.apiOrigin;
  if (typeof configured === 'string' && /^https:\/\//.test(configured)) {
    return configured.replace(/\/$/, '');
  }
  return '';
}

export function authUrl(path: string): string {
  if (Platform.OS === 'web') return path;
  const hosted = publicOrigin();
  if (hosted) return `${hosted}${path}`;
  const host = Constants.expoConfig?.hostUri;
  if (host) return `http://${host}${path}`;
  return path;
}

export async function readServerToken(): Promise<string> {
  try {
    const raw = await readSessionRaw();
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { serverToken?: unknown };
    return typeof parsed.serverToken === 'string' ? parsed.serverToken : '';
  } catch {
    return '';
  }
}

export async function authHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  const token = await readServerToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
