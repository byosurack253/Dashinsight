import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from '@/context/AppProvider';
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

export default function RootLayout() {
  return (
    <AppProvider>
      <EntitlementProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="import" />
            <Stack.Screen name="live-capture" />
            <Stack.Screen name="scan-offer" />
            <Stack.Screen name="peak-times" />
            <Stack.Screen name="goals" />
            <Stack.Screen name="tips" />
            <Stack.Screen name="time" />
            <Stack.Screen name="reports" />
            <Stack.Screen name="pro" />
            <Stack.Screen name="order/[id]" />
          </Stack>
        </ThemeProvider>
      </EntitlementProvider>
    </AppProvider>
  );
}
