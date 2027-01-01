import * as AppleAuthentication from 'expo-apple-authentication';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useAuth } from '@/context/AuthProvider';
import { authUrl } from '@/lib/authApi';

WebBrowser.maybeCompleteAuthSession();

interface AuthConfig {
  google: { available: boolean; clientId: string | null; missing: string[] };
  apple: { available: boolean; serviceId: string | null; missing: string[] };
}

export default function SignInScreen() {
  const { createAccount, signIn, completeProviderSignIn } = useAuth();
  const params = useLocalSearchParams<{ apple_nonce?: string; apple_error?: string }>();
  const [mode, setMode] = useState<'signin' | 'create'>('create');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [configError, setConfigError] = useState('');

  useEffect(() => {
    fetch(authUrl('/auth-config'))
      .then(async (response) => {
        if (!response.ok) throw new Error('Auth server did not answer.');
        setConfig((await response.json()) as AuthConfig);
      })
      .catch(() => {
        setConfigError(
          'Google and Apple sign-in need the DashInsight auth server. This install cannot reach it, and those providers also need store credentials.',
        );
      });
  }, []);

  useEffect(() => {
    const nonce = typeof params.apple_nonce === 'string' ? params.apple_nonce : '';
    const appleError = typeof params.apple_error === 'string' ? params.apple_error : '';
    if (appleError) setMessage(appleError);
    if (!nonce) return;
    fetch(authUrl(`/auth-apple-result?nonce=${encodeURIComponent(nonce)}`))
      .then(async (response) => {
        const body = (await response.json()) as {
          ok?: boolean;
          subject?: string;
          accountId?: string;
          token?: string;
          email?: string | null;
          reason?: string;
        };
        if (!body.ok || !body.subject) {
          setMessage(body.reason || 'Apple sign-in was not verified.');
          return;
        }
        await completeProviderSignIn('apple', body.subject, body.email ?? null, {
          accountId: body.accountId,
          token: body.token,
        });
      })
      .catch(() => setMessage('Apple sign-in could not be verified.'));
  }, [params.apple_nonce, params.apple_error, completeProviderSignIn]);

  async function submitEmail() {
    setBusy(true);
    setMessage('');
    try {
      if (mode === 'create') await createAccount(email, password);
      else await signIn(email, password);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function signInGoogle() {
    setMessage('');
    const missing = config?.google.missing?.join(', ') || 'GOOGLE_CLIENT_ID';
    setMessage(`Google sign-in is not available. Missing: ${missing}.`);
  }

  async function signInApple() {
    setMessage('');
    if (Platform.OS === 'ios') {
      try {
        const available = await AppleAuthentication.isAvailableAsync();
        if (!available) {
          setMessage('Sign in with Apple is not available on this device.');
          return;
        }
        const credential = await AppleAuthentication.signInAsync({
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
        });
        if (!credential.identityToken) {
          setMessage('Apple did not return an identity token. Sign-in did not complete.');
          return;
        }
        const response = await fetch(authUrl('/auth-apple'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identityToken: credential.identityToken }),
        });
        const body = (await response.json()) as {
          ok?: boolean;
          subject?: string;
          accountId?: string;
          token?: string;
          email?: string | null;
          reason?: string;
        };
        if (!body.ok || !body.subject) {
          setMessage(body.reason || 'Apple sign-in was not verified.');
          return;
        }
        await completeProviderSignIn('apple', body.subject, body.email ?? credential.email ?? null, {
          accountId: body.accountId,
          token: body.token,
        });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Apple sign-in did not complete.');
      }
      return;
    }

    const missing = config?.apple.missing?.length
      ? config.apple.missing.join(', ')
      : 'APPLE_SERVICE_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY';
    if (!config?.apple.available || !config.apple.serviceId) {
      setMessage(`Apple sign-in is not available. Missing: ${missing}.`);
      return;
    }

    const origin = Platform.OS === 'web' ? window.location.origin : authUrl('').replace(/\/$/, '');
    const redirectUri = `${origin}/auth-apple-callback`;
    const authorize = new URL('https://appleid.apple.com/auth/authorize');
    authorize.searchParams.set('client_id', config.apple.serviceId);
    authorize.searchParams.set('redirect_uri', redirectUri);
    authorize.searchParams.set('response_type', 'code id_token');
    authorize.searchParams.set('response_mode', 'form_post');
    authorize.searchParams.set('scope', 'name email');
    authorize.searchParams.set('state', origin);
    if (Platform.OS === 'web') {
      window.location.assign(authorize.toString());
      return;
    }
    const result = await WebBrowser.openAuthSessionAsync(authorize.toString(), `${origin}/sign-in`);
    if (result.type !== 'success' || !result.url) {
      setMessage('Apple sign-in did not complete.');
      return;
    }
    const returned = new URL(result.url);
    const nonce = returned.searchParams.get('apple_nonce');
    const appleError = returned.searchParams.get('apple_error');
    if (appleError || !nonce) {
      setMessage(appleError || 'Apple sign-in did not complete.');
      return;
    }
    const response = await fetch(authUrl(`/auth-apple-result?nonce=${encodeURIComponent(nonce)}`));
    const body = (await response.json()) as {
      ok?: boolean;
      subject?: string;
      accountId?: string;
      token?: string;
      email?: string | null;
      reason?: string;
    };
    if (!body.ok || !body.subject) {
      setMessage(body.reason || 'Apple sign-in was not verified.');
      return;
    }
    await completeProviderSignIn('apple', body.subject, body.email ?? null, {
      accountId: body.accountId,
      token: body.token,
    });
  }

  return (
    <Screen>
      <Header title="DashInsight account" />
      <Text style={styles.lead}>Create an account or sign in. Earnings stay on this device and belong to the signed-in account. First launch starts at zero.</Text>

      <Card>
        <View style={styles.modeRow}>
          <Pressable onPress={() => setMode('create')}>
            <Text style={[styles.mode, mode === 'create' && styles.modeOn]}>Create account</Text>
          </Pressable>
          <Pressable onPress={() => setMode('signin')}>
            <Text style={[styles.mode, mode === 'signin' && styles.modeOn]}>Sign in</Text>
          </Pressable>
        </View>
        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Text style={styles.label}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="At least 8 characters"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Pressable style={styles.primary} onPress={() => void submitEmail()} disabled={busy}>
          <Text style={styles.primaryText}>{mode === 'create' ? 'Create email account' : 'Sign in with email'}</Text>
        </Pressable>
      </Card>

      {config?.google.available && config.google.clientId ? (
        <GoogleSignInButton clientId={config.google.clientId} onSignedIn={completeProviderSignIn} onError={setMessage} />
      ) : (
        <Pressable style={styles.secondary} onPress={() => void signInGoogle()}>
          <Text style={styles.secondaryText}>Continue with Google</Text>
        </Pressable>
      )}

      <Pressable style={styles.secondary} onPress={() => void signInApple()}>
        <Text style={styles.secondaryText}>Continue with Apple</Text>
      </Pressable>

      {configError ? <Text style={styles.note}>{configError}</Text> : null}
      {config && !config.google.available ? (
        <Text style={styles.note}>Google sign-in needs {config.google.missing.join(', ')} on the auth server.</Text>
      ) : null}
      {config && !config.apple.available ? (
        <Text style={styles.note}>Apple sign-in needs {config.apple.missing.join(', ')} on the auth server.</Text>
      ) : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </Screen>
  );
}

function GoogleSignInButton({
  clientId,
  onSignedIn,
  onError,
}: {
  clientId: string;
  onSignedIn: (
    provider: 'google' | 'apple',
    subject: string,
    email: string | null,
    server?: { accountId?: string; token?: string },
  ) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: clientId,
    androidClientId: clientId,
    iosClientId: clientId,
  });

  useEffect(() => {
    if (!response) return;
    if (response.type !== 'success') {
      onError('Google sign-in did not complete.');
      return;
    }
    const idToken = response.params.id_token || response.authentication?.idToken;
    if (!idToken) {
      onError('Google did not return an identity token. Sign-in did not complete.');
      return;
    }
    fetch(authUrl('/auth-google'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    })
      .then(async (result) => {
        const body = (await result.json()) as {
          ok?: boolean;
          subject?: string;
          accountId?: string;
          token?: string;
          email?: string | null;
          reason?: string;
        };
        if (!body.ok || !(body.subject || body.accountId) || !body.token) {
          onError(body.reason || 'Google sign-in was not verified.');
          return;
        }
        await onSignedIn('google', body.subject || body.accountId || '', body.email ?? null, {
          accountId: body.accountId,
          token: body.token,
        });
      })
      .catch(() => onError('Google sign-in could not be verified.'));
  }, [response, onError, onSignedIn]);

  return (
    <Pressable style={styles.secondary} disabled={!request} onPress={() => void promptAsync()}>
      <Text style={styles.secondaryText}>Continue with Google</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.muted, lineHeight: 20 },
  modeRow: { flexDirection: 'row', gap: 16, marginBottom: 12 },
  mode: { color: colors.muted, fontWeight: '700' },
  modeOn: { color: colors.red },
  label: { color: colors.muted, marginBottom: 4, marginTop: 8 },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  primary: {
    backgroundColor: colors.red,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
  },
  primaryText: { color: colors.text, fontWeight: '800' },
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.card,
  },
  secondaryText: { color: colors.text, fontWeight: '800' },
  note: { color: colors.muted, lineHeight: 18 },
  message: { color: colors.text, lineHeight: 20 },
});
