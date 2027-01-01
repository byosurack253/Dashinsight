import { addHotspotReport, listHotspots } from '../server/hotspots';
import { consumeRateLimit } from '../server/rateLimit';
import { requireSession } from '../server/sessions';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ACCOUNT_WRITES = 30;
const MAX_GLOBAL_WRITES = 300;

export async function GET() {
  return Response.json({
    hosted: true,
    hotspots: await listHotspots(),
  });
}

export async function POST(request: Request) {
  const session = await requireSession(request);
  if (session instanceof Response) {
    return Response.json({ ok: false, reason: 'Sign in before sharing a hotspot report.' }, { status: 401 });
  }

  if (!(await consumeRateLimit('hotspot-write-global', MAX_GLOBAL_WRITES, WINDOW_MS))) {
    return Response.json({ ok: false, reason: 'Too many hotspot reports were sent. Try again later.' }, { status: 429 });
  }
  if (!(await consumeRateLimit(`hotspot-write:${session.id}`, MAX_ACCOUNT_WRITES, WINDOW_MS))) {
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
