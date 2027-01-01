import { verifyGoogleIdToken } from '../server/authProviders';
import { consumeRateLimit } from '../server/rateLimit';
import { signInProvider } from '../server/sessions';

export async function POST(request: Request) {
  if (!(await consumeRateLimit('google-auth-global', 80, 10 * 60 * 1000))) {
    return Response.json({ ok: false, reason: 'Too many Google sign-in attempts. Try again later.' }, { status: 429 });
  }
  let idToken = '';
  try {
    const body = (await request.json()) as { idToken?: unknown };
    idToken = typeof body.idToken === 'string' ? body.idToken : '';
  } catch {
    return Response.json({ ok: false, reason: 'Google did not return an identity token.' });
  }
  const verified = await verifyGoogleIdToken(idToken);
  if (!verified.ok) return Response.json(verified);
  return Response.json(await signInProvider('google', verified.subject, verified.email));
}
