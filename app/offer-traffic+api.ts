import { lookupTraffic, TRAFFIC_FAILED } from '../server/tomtomTraffic';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 20;
const hits = new Map<string, number[]>();

function callerKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || 'unknown';
}

function overLimit(request: Request): boolean {
  const key = callerKey(request);
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  return false;
}

export async function POST(request: Request) {
  if (overLimit(request)) {
    return Response.json(
      { included: false, reason: 'Traffic was not included. Too many traffic lookups were requested. Try again later.' },
      { status: 429 },
    );
  }

  const apiKey = process.env.TOMTOM_API_KEY?.trim() ?? '';
  let pickup = '';
  let dropoff = '';
  try {
    const body = (await request.json()) as { pickup?: unknown; dropoff?: unknown };
    pickup = typeof body.pickup === 'string' ? body.pickup.slice(0, 180) : '';
    dropoff = typeof body.dropoff === 'string' ? body.dropoff.slice(0, 180) : '';
  } catch {
    return Response.json({ included: false, reason: TRAFFIC_FAILED });
  }

  const result = await lookupTraffic({ pickup, dropoff, apiKey });
  return Response.json(result);
}
