import { exchangeAppleCode, storeAppleResult, verifyAppleIdentityToken } from '../server/authProviders';

async function finish(request: Request, form: URLSearchParams) {
  const error = form.get('error');
  const state = form.get('state') || '';
  const returnTo = safeReturn(state, request);
  if (error) {
    return Response.redirect(`${returnTo}${returnTo.includes('?') ? '&' : '?'}apple_error=${encodeURIComponent('Apple sign-in did not complete.')}`, 302);
  }
  const identityToken = form.get('id_token') || '';
  const code = form.get('code') || '';
  const redirectUri = new URL('/auth-apple-callback', request.url).toString();
  const verified = identityToken
    ? await verifyAppleIdentityToken(identityToken)
    : code
      ? await exchangeAppleCode(code, redirectUri)
      : { ok: false as const, reason: 'Apple did not return an identity token.' };
  if (!verified.ok) {
    return Response.redirect(`${returnTo}${returnTo.includes('?') ? '&' : '?'}apple_error=${encodeURIComponent(verified.reason)}`, 302);
  }
  const nonce = storeAppleResult(verified);
  return Response.redirect(`${returnTo}${returnTo.includes('?') ? '&' : '?'}apple_nonce=${nonce}`, 302);
}

function safeReturn(state: string, request: Request): string {
  try {
    const url = new URL(state);
    const here = new URL(request.url);
    if (url.origin === here.origin) return `${url.origin}/sign-in`;
  } catch {
    // Fall through to this server's sign-in page.
  }
  return `${new URL(request.url).origin}/sign-in`;
}

export async function POST(request: Request) {
  const form = new URLSearchParams(await request.text());
  return finish(request, form);
}

export async function GET(request: Request) {
  return finish(request, new URL(request.url).searchParams);
}
