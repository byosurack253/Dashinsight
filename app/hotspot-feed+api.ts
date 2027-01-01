import { addHotspotReport, listHotspots } from '../server/hotspots';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 30;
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

export async function GET() {
  return Response.json({
    hosted: true,
    hotspots: await listHotspots(),
  });
}

export async function POST(request: Request) {
  if (overLimit(request)) {
    return Response.json({ ok: false, reason: 'Too many hotspot reports were sent. Try again later.' }, { status: 429 });
  }
  let area = '';
  let occurredAt = '';
  let lat: unknown;
  let lon: unknown;
  try {
    const body = (await request.json()) as { area?: unknown; occurredAt?: unknown; lat?: unknown; lon?: unknown };
    area = typeof body.area === 'string' ? body.area : '';
    occurredAt = typeof body.occurredAt === 'string' ? body.occurredAt : '';
    lat = body.lat;
    lon = body.lon;
  } catch {
    return Response.json({ ok: false, reason: 'The hotspot report could not be read.' }, { status: 400 });
  }
  const result = await addHotspotReport(area, occurredAt, lat, lon);
  return Response.json(result, { status: result.ok ? 200 : 400 });
}
