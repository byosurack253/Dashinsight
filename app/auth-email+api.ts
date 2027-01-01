import { consumeRateLimit } from '../server/rateLimit';
import { createEmailAccount, signInEmail, validEmail } from '../server/sessions';

const WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  let mode = '';
  let email = '';
  let password = '';
  try {
    const body = (await request.json()) as { mode?: unknown; email?: unknown; password?: unknown };
    mode = typeof body.mode === 'string' ? body.mode : '';
    email = typeof body.email === 'string' ? body.email : '';
    password = typeof body.password === 'string' ? body.password : '';
  } catch {
    return Response.json({ ok: false, reason: 'The email sign-in request could not be read.' }, { status: 400 });
  }

  const emailKey = email.trim().toLowerCase() || 'missing';
  if (!(await consumeRateLimit('email-auth-global', 80, WINDOW_MS))) {
    return Response.json({ ok: false, reason: 'Too many email sign-in attempts. Try again later.' }, { status: 429 });
  }
  if (validEmail(emailKey) && !(await consumeRateLimit(`email-auth:${emailKey}`, 12, WINDOW_MS))) {
    return Response.json({ ok: false, reason: 'Too many email sign-in attempts. Try again later.' }, { status: 429 });
  }

  if (mode === 'create') {
    const created = await createEmailAccount(email, password);
    return Response.json(created, { status: created.ok ? 200 : 400 });
  }
  if (mode === 'signin') {
    const signedIn = await signInEmail(email, password);
    return Response.json(signedIn, { status: signedIn.ok ? 200 : 401 });
  }
  return Response.json({ ok: false, reason: 'Choose create or sign in.' }, { status: 400 });
}
