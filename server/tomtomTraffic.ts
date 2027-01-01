import type { TrafficEstimate } from '../lib/types';

export const TRAFFIC_UNSET =
  'Traffic was not included. No live traffic or maps API is available without a key.';
export const TRAFFIC_FAILED =
  'Traffic was not included. Pickup or dropoff could not be routed with live traffic.';
export const TRAFFIC_MISSING_PLACES =
  'Traffic was not included. Pickup and dropoff were not both available to route.';

type LatLon = { lat: number; lon: number };

export async function lookupTraffic(options: {
  pickup: string;
  dropoff: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
}): Promise<TrafficEstimate> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    return { included: false, reason: TRAFFIC_UNSET };
  }

  const pickup = options.pickup.trim();
  const dropoff = options.dropoff.trim();
  if (!pickup || !dropoff) {
    return { included: false, reason: TRAFFIC_MISSING_PLACES };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const origin = await geocode(pickup, apiKey, fetchImpl);
    const destination = await geocode(dropoff, apiKey, fetchImpl);
    if (!origin || !destination) {
      return { included: false, reason: TRAFFIC_FAILED };
    }
    const route = await routeWithTraffic(origin, destination, apiKey, fetchImpl);
    if (!route) {
      return { included: false, reason: TRAFFIC_FAILED };
    }
    return { included: true, minutes: route.minutes, delayMinutes: route.delayMinutes };
  } catch {
    return { included: false, reason: TRAFFIC_FAILED };
  }
}

async function geocode(query: string, apiKey: string, fetchImpl: typeof fetch): Promise<LatLon | null> {
  const url = new URL(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(query)}.json`);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('limit', '1');
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    results?: Array<{ position?: { lat?: number; lon?: number } }>;
  };
  const position = data.results?.[0]?.position;
  if (typeof position?.lat !== 'number' || typeof position?.lon !== 'number') return null;
  return { lat: position.lat, lon: position.lon };
}

async function routeWithTraffic(
  origin: LatLon,
  destination: LatLon,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<{ minutes: number; delayMinutes: number } | null> {
  const path = `${origin.lat},${origin.lon}:${destination.lat},${destination.lon}`;
  const url = new URL(`https://api.tomtom.com/routing/1/calculateRoute/${path}/json`);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('traffic', 'true');
  url.searchParams.set('travelMode', 'car');
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    routes?: Array<{ summary?: { travelTimeInSeconds?: number; trafficDelayInSeconds?: number } }>;
  };
  const summary = data.routes?.[0]?.summary;
  const seconds = summary?.travelTimeInSeconds;
  if (typeof seconds !== 'number' || seconds <= 0) return null;
  const delaySeconds = typeof summary?.trafficDelayInSeconds === 'number' ? summary.trafficDelayInSeconds : 0;
  return {
    minutes: Math.max(1, Math.round(seconds / 60)),
    delayMinutes: Math.max(0, Math.round(delaySeconds / 60)),
  };
}
