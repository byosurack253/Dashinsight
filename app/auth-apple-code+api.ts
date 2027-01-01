import { exchangeAppleCode } from '../server/authProviders';
import { signInProvider } from '../server/sessions';

export async function POST(request: Request) {
  let code = '';
  let redirectUri = '';
  try {
    const body = (await request.json()) as { code?: unknown; redirectUri?: unknown };
    code = typeof body.code === 'string' ? body.code : '';
    redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri : '';
  } catch {
    return Response.json({ ok: false, reason: 'Apple did not return an authorization code.' });
  }
  if (!code || !redirectUri) {
    return Response.json({ ok: false, reason: 'Apple did not return an authorization code.' });
  }
  const verified = await exchangeAppleCode(code, redirectUri);
  if (!verified.ok) return Response.json(verified);
  const session = await signInProvider('apple', verified.subject, verified.email);
  if (!session.ok) return Response.json(session);
  return Response.json({ ...session, subject: verified.subject });
}
