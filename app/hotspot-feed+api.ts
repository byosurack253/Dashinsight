import { addHotspotReport, listHotspots } from '../server/hotspots';

export async function GET() {
  return Response.json({
    hosted: true,
    hotspots: await listHotspots(),
  });
}

export async function POST(request: Request) {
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
