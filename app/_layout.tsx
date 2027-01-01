import { DarkTheme, Redirect, Stack, ThemeProvider, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '@/context/AppProvider';
import { AuthProvider, useAuth } from '@/context/AuthProvider';
import { EntitlementProvider } from '@/context/EntitlementProvider';
import { colors } from '@/constants/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.bg,
    primary: colors.red,
    text: colors.text,
    border: colors.border,
  },
};

function RootNavigator() {
  const { ready, session } = useAuth();
  const segments = useSegments();
  const onSignIn = segments[0] === 'sign-in';

  if (!ready) return null;
  if (!session && !onSignIn) return <Redirect href="/sign-in" />;
  if (session && onSignIn) return <Redirect href="/" />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="account" />
      <Stack.Screen name="import" />
      <Stack.Screen name="live-capture" />
      <Stack.Screen name="scan-offer" />
      <Stack.Screen name="peak-times" />
      <Stack.Screen name="goals" />
      <Stack.Screen name="tips" />
      <Stack.Screen name="time" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="pro" />
      <Stack.Screen name="hotspots" />
      <Stack.Screen name="order/[id]" />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppProvider>
          <EntitlementProvider>
            <ThemeProvider value={theme}>
              <StatusBar style="light" />
              <RootNavigator />
            </ThemeProvider>
          </EntitlementProvider>
        </AppProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
