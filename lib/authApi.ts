import Constants from 'expo-constants';
import { Platform } from 'react-native';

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
