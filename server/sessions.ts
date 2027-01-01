import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { sql } from './db';

const scrypt = promisify(scryptCallback);
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ServerAccount {
  id: string;
  provider: 'email' | 'google' | 'apple';
  email: string | null;
  subject: string;
}

export interface IssuedSession {
  ok: true;
  accountId: string;
  provider: ServerAccount['provider'];
  email: string | null;
  token: string;
}

export interface SessionFailure {
  ok: false;
  reason: string;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validEmail(email: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(email));
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return derived.toString('hex');
}

function passwordsMatch(actual: string, expected: string): boolean {
  const left = Buffer.from(actual, 'hex');
  const right = Buffer.from(expected, 'hex');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

async function issueSession(account: ServerAccount): Promise<IssuedSession> {
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await sql(`delete from sessions where expires_at < now()`);
  await sql(`insert into sessions (token_hash, account_id, expires_at) values ($1, $2, $3)`, [
    hashToken(token),
    account.id,
    expires,
  ]);
  return {
    ok: true,
    accountId: account.id,
    provider: account.provider,
    email: account.email,
    token,
  };
}

export async function createEmailAccount(email: string, password: string): Promise<IssuedSession | SessionFailure> {
  const normalized = normalizeEmail(email);
  if (!validEmail(normalized)) return { ok: false, reason: 'Enter a valid email address.' };
  if (password.length < 8) return { ok: false, reason: 'Password must be at least 8 characters.' };
  const existing = await sql<{ id: string }>(
    `select id from accounts where provider = 'email' and subject = $1`,
    [normalized],
  );
  if (existing.length > 0) {
    return { ok: false, reason: 'An account with that email already exists. Sign in instead.' };
  }
  const salt = randomBytes(16).toString('hex');
  const account: ServerAccount = {
    id: `acct-${randomBytes(12).toString('hex')}`,
    provider: 'email',
    email: normalized,
    subject: normalized,
  };
  await sql(
    `insert into accounts (id, provider, email, subject, password_salt, password_hash)
     values ($1, $2, $3, $4, $5, $6)`,
    [account.id, account.provider, account.email, account.subject, salt, await hashPassword(password, salt)],
  );
  return issueSession(account);
}

export async function signInEmail(email: string, password: string): Promise<IssuedSession | SessionFailure> {
  const normalized = normalizeEmail(email);
  const rows = await sql<{
    id: string;
    email: string | null;
    subject: string;
    password_salt: string | null;
    password_hash: string | null;
  }>(`select id, email, subject, password_salt, password_hash from accounts where provider = 'email' and subject = $1`, [
    normalized,
  ]);
  const account = rows[0];
  if (!account?.password_salt || !account.password_hash) {
    return { ok: false, reason: 'Email or password is incorrect.' };
  }
  const hashed = await hashPassword(password, account.password_salt);
  if (!passwordsMatch(hashed, account.password_hash)) {
    return { ok: false, reason: 'Email or password is incorrect.' };
  }
  return issueSession({
    id: account.id,
    provider: 'email',
    email: account.email,
    subject: account.subject,
  });
}

export async function signInProvider(
  provider: 'google' | 'apple',
  subject: string,
  email: string | null,
): Promise<IssuedSession | SessionFailure> {
  const trimmed = subject.trim();
  if (!trimmed) return { ok: false, reason: 'The identity provider did not return a subject.' };
  const existing = await sql<ServerAccount>(
    `select id, provider, email, subject from accounts where provider = $1 and subject = $2`,
    [provider, trimmed],
  );
  if (existing[0]) {
    return issueSession({
      id: existing[0].id,
      provider,
      email: existing[0].email ?? email,
      subject: existing[0].subject,
    });
  }
  const account: ServerAccount = {
    id: `acct-${randomBytes(12).toString('hex')}`,
    provider,
    email,
    subject: trimmed,
  };
  await sql(`insert into accounts (id, provider, email, subject) values ($1, $2, $3, $4)`, [
    account.id,
    account.provider,
    account.email,
    account.subject,
  ]);
  return issueSession(account);
}

export function readBearerToken(request: Request): string {
  const header = request.headers.get('authorization') ?? '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

export async function readSessionAccount(request: Request): Promise<ServerAccount | null> {
  const token = readBearerToken(request);
  if (!token) return null;
  const rows = await sql<ServerAccount>(
    `select accounts.id, accounts.provider, accounts.email, accounts.subject
     from sessions
     join accounts on accounts.id = sessions.account_id
     where sessions.token_hash = $1
       and sessions.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function requireSession(request: Request): Promise<ServerAccount | Response> {
  const account = await readSessionAccount(request);
  if (account) return account;
  return Response.json(
    { ok: false, included: false, reason: 'Sign in before using this DashInsight server route.' },
    { status: 401 },
  );
}
