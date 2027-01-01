export interface AuthConfig {
  google: {
    available: boolean;
    clientId: string | null;
    missing: string[];
  };
}

export interface VerifiedIdentity {
  ok: true;
  provider: 'google';
  subject: string;
  email: string | null;
}

export interface AuthFailure {
  ok: false;
  reason: string;
}

function env(name: string): string {
  return process.env[name]?.trim() ?? '';
}

export function readAuthConfig(): AuthConfig {
  const googleClientId = env('GOOGLE_CLIENT_ID');
  return {
    google: {
      available: Boolean(googleClientId),
      clientId: googleClientId || null,
      missing: googleClientId ? [] : ['GOOGLE_CLIENT_ID'],
    },
  };
}

export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedIdentity | AuthFailure> {
  const clientId = env('GOOGLE_CLIENT_ID');
  if (!clientId) {
    return { ok: false, reason: 'Google sign-in is not configured. GOOGLE_CLIENT_ID is missing.' };
  }
  if (!idToken.trim()) {
    return { ok: false, reason: 'Google did not return an identity token.' };
  }
  try {
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!response.ok) {
      return { ok: false, reason: 'Google rejected the identity token.' };
    }
    const body = (await response.json()) as { aud?: string; sub?: string; email?: string; email_verified?: string };
    if (body.aud !== clientId || !body.sub) {
      return { ok: false, reason: 'Google identity token did not match this app.' };
    }
    return {
      ok: true,
      provider: 'google',
      subject: body.sub,
      email: typeof body.email === 'string' ? body.email : null,
    };
  } catch {
    return { ok: false, reason: 'Google token verification failed.' };
  }
}
