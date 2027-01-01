import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

export type AccountProvider = 'email' | 'google' | 'apple';

export interface AccountRecord {
  id: string;
  provider: AccountProvider;
  email: string | null;
  subject: string;
  passwordSalt: string | null;
  passwordHash: string | null;
  createdAt: string;
}

export interface Session {
  accountId: string;
  provider: AccountProvider;
  email: string | null;
}

const ACCOUNTS_KEY = 'dashinsight.accounts.v1';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));
}

async function loadAccounts(): Promise<AccountRecord[]> {
  const raw = await AsyncStorage.getItem(ACCOUNTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as AccountRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveAccounts(accounts: AccountRecord[]): Promise<void> {
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

async function hashPassword(password: string, salt: string): Promise<string> {
  let value = `${salt}:${password}`;
  for (let i = 0; i < 12000; i += 1) {
    value = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
  }
  return value;
}

function newId(): string {
  return `acct-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function createEmailAccount(email: string, password: string): Promise<Session> {
  const normalized = normalizeEmail(email);
  if (!validEmail(normalized)) throw new Error('Enter a valid email address.');
  if (password.length < 8) throw new Error('Password must be at least 8 characters.');
  const accounts = await loadAccounts();
  if (accounts.some((account) => account.provider === 'email' && account.email === normalized)) {
    throw new Error('An account with that email already exists. Sign in instead.');
  }
  const salt = Array.from(await Crypto.getRandomBytesAsync(16))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  const account: AccountRecord = {
    id: newId(),
    provider: 'email',
    email: normalized,
    subject: normalized,
    passwordSalt: salt,
    passwordHash: await hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
  await saveAccounts([...accounts, account]);
  return { accountId: account.id, provider: 'email', email: account.email };
}

export async function signInEmail(email: string, password: string): Promise<Session> {
  const normalized = normalizeEmail(email);
  const accounts = await loadAccounts();
  const account = accounts.find((item) => item.provider === 'email' && item.email === normalized);
  if (!account?.passwordSalt || !account.passwordHash) {
    throw new Error('Email or password is incorrect.');
  }
  const hash = await hashPassword(password, account.passwordSalt);
  if (hash !== account.passwordHash) {
    throw new Error('Email or password is incorrect.');
  }
  return { accountId: account.id, provider: 'email', email: account.email };
}

export async function signInProvider(provider: 'google' | 'apple', subject: string, email: string | null): Promise<Session> {
  const accounts = await loadAccounts();
  const existing = accounts.find((account) => account.provider === provider && account.subject === subject);
  if (existing) {
    return { accountId: existing.id, provider, email: existing.email ?? email };
  }
  const account: AccountRecord = {
    id: newId(),
    provider,
    email,
    subject,
    passwordSalt: null,
    passwordHash: null,
    createdAt: new Date().toISOString(),
  };
  await saveAccounts([...accounts, account]);
  return { accountId: account.id, provider, email };
}
