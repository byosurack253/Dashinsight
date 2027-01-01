import Constants from 'expo-constants';
import { Platform } from 'react-native';

export function authUrl(path: string): string {
  if (Platform.OS === 'web') return path;
  const host = Constants.expoConfig?.hostUri;
  if (host) return `http://${host}${path}`;
  return path;
}
