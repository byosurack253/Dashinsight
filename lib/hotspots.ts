import AsyncStorage from '@react-native-async-storage/async-storage';
import { authUrl } from '@/lib/authApi';

export interface HotspotSummary {
  area: string;
  recentOrderCount: number;
  freshestAt: string;
  freshness: string;
}

function optInKey(accountId: string) {
  return `dashinsight.hotspots.optin.${accountId}`;
}

export async function readHotspotOptIn(accountId: string): Promise<boolean> {
  return (await AsyncStorage.getItem(optInKey(accountId))) === 'yes';
}

export async function writeHotspotOptIn(accountId: string, enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(optInKey(accountId), enabled ? 'yes' : 'no');
}

export async function fetchHotspots(): Promise<{ ok: true; hotspots: HotspotSummary[] } | { ok: false; reason: string }> {
  try {
    const response = await fetch(authUrl('/hotspot-feed'));
    if (!response.ok) {
      return { ok: false, reason: 'The shared hotspot service did not answer.' };
    }
    const body = (await response.json()) as { hotspots?: HotspotSummary[] };
    return { ok: true, hotspots: Array.isArray(body.hotspots) ? body.hotspots : [] };
  } catch {
    return {
      ok: false,
      reason: 'The shared hotspot service is not reachable from this install. It still has to be hosted at a public URL the phone can open.',
    };
  }
}

export async function shareHotspotReport(area: string, occurredAt: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const response = await fetch(authUrl('/hotspot-feed'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ area, occurredAt }),
    });
    const body = (await response.json()) as { ok?: boolean; reason?: string };
    if (!response.ok || !body.ok) {
      return { ok: false, reason: body.reason || 'The hotspot report was not accepted.' };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      reason: 'The shared hotspot service is not reachable from this install. The report stayed on this device.',
    };
  }
}

export function orderTimestamp(date: string, time: string): string {
  const parsed = new Date(`${date}T${time || '12:00'}:00`);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}
