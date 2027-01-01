import { Link } from 'expo-router';
import { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useEntitlement } from '@/context/EntitlementProvider';

export function ProGate({
  title,
  feature,
  children,
}: {
  title: string;
  feature: string;
  children: ReactNode;
}) {
  const { ready, isPro } = useEntitlement();

  if (!ready) {
    return (
      <Screen>
        <Header title={title} back />
        <ActivityIndicator color={colors.red} />
      </Screen>
    );
  }

  if (isPro) return <>{children}</>;

  return (
    <Screen>
      <Header title={title} back />
      <Card>
        <Text style={styles.kicker}>DashInsight Pro</Text>
        <Text style={styles.title}>{feature} is a Pro feature</Text>
        <Text style={styles.copy}>
          Free stays usable: dashboard, order history, screenshot import, and weekly profit. Pro is $7.99 a month or $59.99 a year, with a 7-day trial. No ads.
        </Text>
        <Link href="/pro" asChild>
          <Pressable style={styles.button}>
            <Text style={styles.buttonText}>See Pro</Text>
          </Pressable>
        </Link>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { color: colors.red, fontWeight: '800', marginBottom: 6 },
  title: { color: colors.text, fontWeight: '800', fontSize: 20, marginBottom: 8 },
  copy: { color: colors.muted, lineHeight: 20, marginBottom: 16 },
  button: {
    backgroundColor: colors.red,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: { color: colors.text, fontWeight: '800' },
});
