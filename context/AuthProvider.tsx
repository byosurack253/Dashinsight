import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createEmailAccount, signInEmail, signInProvider, type Session } from '@/lib/accounts';
import { clearSessionRaw, readSessionRaw, writeSessionRaw } from '@/lib/sessionStore';
import { setStorageAccount } from '@/lib/storage';

interface AuthContextValue {
  ready: boolean;
  session: Session | null;
  createAccount: (email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  completeProviderSignIn: (
    provider: 'google' | 'apple',
    subject: string,
    email: string | null,
    server?: { accountId?: string; token?: string },
  ) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function persistSession(session: Session | null) {
  setStorageAccount(session?.accountId ?? null);
  if (session) await writeSessionRaw(JSON.stringify(session));
  else await clearSessionRaw();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    readSessionRaw()
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as Session;
        if (parsed?.accountId) {
          setStorageAccount(parsed.accountId);
          setSession(parsed);
        }
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const createAccount = useCallback(async (email: string, password: string) => {
    const next = await createEmailAccount(email, password);
    await persistSession(next);
    setSession(next);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const next = await signInEmail(email, password);
    await persistSession(next);
    setSession(next);
  }, []);

  const completeProviderSignIn = useCallback(
    async (
      provider: 'google' | 'apple',
      subject: string,
      email: string | null,
      server?: { accountId?: string; token?: string },
    ) => {
      const next = await signInProvider(provider, subject, email, server);
      await persistSession(next);
      setSession(next);
    },
    [],
  );

  const signOut = useCallback(async () => {
    await persistSession(null);
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({ ready, session, createAccount, signIn, completeProviderSignIn, signOut }),
    [ready, session, createAccount, signIn, completeProviderSignIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
