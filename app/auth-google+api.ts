import { verifyGoogleIdToken } from '../server/authProviders';

export async function POST(request: Request) {
  let idToken = '';
  try {
    const body = (await request.json()) as { idToken?: unknown };
    idToken = typeof body.idToken === 'string' ? body.idToken : '';
  } catch {
    return Response.json({ ok: false, reason: 'Google did not return an identity token.' });
  }
  return Response.json(await verifyGoogleIdToken(idToken));
}
