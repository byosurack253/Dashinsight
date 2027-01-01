import { takeAppleResult } from '../server/authProviders';
import { signInProvider } from '../server/sessions';

export async function GET(request: Request) {
  const nonce = new URL(request.url).searchParams.get('nonce') || '';
  const identity = nonce ? takeAppleResult(nonce) : null;
  if (!identity) {
    return Response.json({ ok: false, reason: 'Apple sign-in result expired or was already used.' });
  }
  const session = await signInProvider('apple', identity.subject, identity.email);
  if (!session.ok) return Response.json(session);
  return Response.json({ ...session, subject: identity.subject });
}
