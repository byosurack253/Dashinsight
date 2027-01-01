import { lookupTraffic, TRAFFIC_FAILED } from '../server/tomtomTraffic';

export async function POST(request: Request) {
  const apiKey = process.env.TOMTOM_API_KEY?.trim() ?? '';
  let pickup = '';
  let dropoff = '';
  try {
    const body = (await request.json()) as { pickup?: unknown; dropoff?: unknown };
    pickup = typeof body.pickup === 'string' ? body.pickup : '';
    dropoff = typeof body.dropoff === 'string' ? body.dropoff : '';
  } catch {
    return Response.json({ included: false, reason: TRAFFIC_FAILED });
  }

  const result = await lookupTraffic({ pickup, dropoff, apiKey });
  return Response.json(result);
}
