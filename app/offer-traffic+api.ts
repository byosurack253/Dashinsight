import { consumeRateLimit } from '../server/rateLimit';
import { requireSession } from '../server/sessions';
import { lookupTraffic, TRAFFIC_FAILED } from '../server/tomtomTraffic';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ACCOUNT_REQUESTS = 20;
const MAX_GLOBAL_REQUESTS = 200;

export async function POST(request: Request) {
  const session = await requireSession(request);
  if (session instanceof Response) return session;

  if (!(await consumeRateLimit('traffic-global', MAX_GLOBAL_REQUESTS, WINDOW_MS))) {
    return Response.json(
      { included: false, reason: 'Traffic was not included. Too many traffic lookups were requested. Try again later.' },
      { status: 429 },
    );
  }
  if (!(await consumeRateLimit(`traffic:${session.id}`, MAX_ACCOUNT_REQUESTS, WINDOW_MS))) {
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
