import { createPrivateKey, createPublicKey, randomBytes, sign, verify } from 'crypto';

export interface AuthConfig {
  google: {
    available: boolean;
    clientId: string | null;
    missing: string[];
  };
  apple: {
    available: boolean;
    serviceId: string | null;
    missing: string[];
  };
}

export interface VerifiedIdentity {
  ok: true;
  provider: 'google' | 'apple';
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
  const appleServiceId = env('APPLE_SERVICE_ID');
  const appleMissing = ['APPLE_SERVICE_ID', 'APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY'].filter((name) => !env(name));
  return {
    google: {
      available: Boolean(googleClientId),
      clientId: googleClientId || null,
      missing: googleClientId ? [] : ['GOOGLE_CLIENT_ID'],
    },
    apple: {
      available: appleMissing.length === 0,
      serviceId: appleServiceId || null,
      missing: appleMissing,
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

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function verifyAppleIdentityToken(identityToken: string): Promise<VerifiedIdentity | AuthFailure> {
  const config = readAuthConfig();
  if (!config.apple.available) {
    return {
      ok: false,
      reason: `Apple sign-in is not configured. Missing: ${config.apple.missing.join(', ')}.`,
    };
  }
  const payload = decodeJwtPayload(identityToken);
  if (!payload || payload.iss !== 'https://appleid.apple.com' || typeof payload.sub !== 'string') {
    return { ok: false, reason: 'Apple did not return a usable identity token.' };
  }
  const audience = config.apple.serviceId;
  if (payload.aud !== audience && payload.aud !== 'app.dashinsight.local') {
    return { ok: false, reason: 'Apple identity token did not match this app.' };
  }
  if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) {
    return { ok: false, reason: 'Apple identity token has expired.' };
  }
  try {
    const keysResponse = await fetch('https://appleid.apple.com/auth/keys');
    if (!keysResponse.ok) {
      return { ok: false, reason: 'Apple signing keys could not be loaded.' };
    }
    const keys = (await keysResponse.json()) as { keys?: Array<Record<string, string>> };
    const [headerPart, payloadPart, signaturePart] = identityToken.split('.');
    const header = JSON.parse(Buffer.from(headerPart.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) as {
      kid?: string;
      alg?: string;
    };
    const jwk = keys.keys?.find((key) => key.kid === header.kid);
    if (!jwk || header.alg !== 'RS256') {
      return { ok: false, reason: 'Apple identity token was not signed by Apple.' };
    }
    const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
    const signature = Buffer.from(signaturePart.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const signed = Buffer.from(`${headerPart}.${payloadPart}`);
    if (!verify('RSA-SHA256', signed, publicKey, signature)) {
      return { ok: false, reason: 'Apple identity token signature is invalid.' };
    }
  } catch {
    return { ok: false, reason: 'Apple token verification failed.' };
  }
  return {
    ok: true,
    provider: 'apple',
    subject: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : null,
  };
}

function appleClientSecret(): string | null {
  const teamId = env('APPLE_TEAM_ID');
  const keyId = env('APPLE_KEY_ID');
  const serviceId = env('APPLE_SERVICE_ID');
  const privateKey = env('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n');
  if (!teamId || !keyId || !serviceId || !privateKey) return null;
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      iss: teamId,
      iat: now,
      exp: now + 60 * 20,
      aud: 'https://appleid.apple.com',
      sub: serviceId,
    }),
  ).toString('base64url');
  const key = createPrivateKey(privateKey);
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${header}.${payload}.${signature.toString('base64url')}`;
}

export async function exchangeAppleCode(code: string, redirectUri: string): Promise<VerifiedIdentity | AuthFailure> {
  const config = readAuthConfig();
  if (!config.apple.available || !config.apple.serviceId) {
    return { ok: false, reason: `Apple sign-in is not configured. Missing: ${config.apple.missing.join(', ')}.` };
  }
  const clientSecret = appleClientSecret();
  if (!clientSecret) {
    return { ok: false, reason: 'Apple sign-in is not configured. The Apple private key could not be read.' };
  }
  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: config.apple.serviceId,
      client_secret: clientSecret,
    });
    const response = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const json = (await response.json()) as { id_token?: string; error?: string };
    if (!response.ok || !json.id_token) {
      return { ok: false, reason: 'Apple did not accept the authorization code.' };
    }
    return verifyAppleIdentityToken(json.id_token);
  } catch {
    return { ok: false, reason: 'Apple code exchange failed.' };
  }
}

const appleResults = new Map<string, { expires: number; identity: VerifiedIdentity }>();

export function storeAppleResult(identity: VerifiedIdentity): string {
  const nonce = randomBytes(16).toString('hex');
  appleResults.set(nonce, { expires: Date.now() + 5 * 60 * 1000, identity });
  return nonce;
}

export function takeAppleResult(nonce: string): VerifiedIdentity | null {
  const stored = appleResults.get(nonce);
  appleResults.delete(nonce);
  if (!stored || stored.expires < Date.now()) return null;
  return stored.identity;
}
