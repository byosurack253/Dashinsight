import { readSessionAccount } from '../server/sessions';

export async function GET(request: Request) {
  const account = await readSessionAccount(request);
  if (!account) {
    return Response.json({ ok: false, reason: 'Sign in before using this DashInsight server route.' }, { status: 401 });
  }
  return Response.json({
    ok: true,
    accountId: account.id,
    provider: account.provider,
    email: account.email,
  });
}
