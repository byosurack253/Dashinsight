import { verifyAppleIdentityToken } from '../server/authProviders';
import { signInProvider } from '../server/sessions';

export async function POST(request: Request) {
  let identityToken = '';
  try {
    const body = (await request.json()) as { identityToken?: unknown };
    identityToken = typeof body.identityToken === 'string' ? body.identityToken : '';
  } catch {
    return Response.json({ ok: false, reason: 'Apple did not return an identity token.' });
  }
  const verified = await verifyAppleIdentityToken(identityToken);
  if (!verified.ok) return Response.json(verified);
  const session = await signInProvider('apple', verified.subject, verified.email);
  if (!session.ok) return Response.json(session);
  return Response.json({ ...session, subject: verified.subject });
}
