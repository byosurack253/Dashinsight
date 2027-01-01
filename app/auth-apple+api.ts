import { verifyAppleIdentityToken } from '../server/authProviders';

export async function POST(request: Request) {
  let identityToken = '';
  try {
    const body = (await request.json()) as { identityToken?: unknown };
    identityToken = typeof body.identityToken === 'string' ? body.identityToken : '';
  } catch {
    return Response.json({ ok: false, reason: 'Apple did not return an identity token.' });
  }
  return Response.json(await verifyAppleIdentityToken(identityToken));
}
