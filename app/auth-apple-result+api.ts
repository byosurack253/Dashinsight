import { takeAppleResult } from '../server/authProviders';

export async function GET(request: Request) {
  const nonce = new URL(request.url).searchParams.get('nonce') || '';
  const identity = nonce ? takeAppleResult(nonce) : null;
  if (!identity) {
    return Response.json({ ok: false, reason: 'Apple sign-in result expired or was already used.' });
  }
  return Response.json(identity);
}
