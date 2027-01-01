import { Pressable, StyleSheet, Text } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useAuth } from '@/context/AuthProvider';

export default function AccountScreen() {
  const { session, signOut } = useAuth();
  return (
    <Screen>
      <Header title="Account" back />
      <Card>
        <Text style={styles.label}>Signed in with {session?.provider ?? 'none'}</Text>
        <Text style={styles.value}>{session?.email || 'No email on this account'}</Text>
        <Text style={styles.note}>Earnings for this account stay on this device.</Text>
      </Card>
      <Pressable style={styles.button} onPress={() => void signOut()}>
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.muted, marginBottom: 6 },
  value: { color: colors.text, fontWeight: '800', fontSize: 18 },
  note: { color: colors.muted, marginTop: 8 },
  button: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: { color: colors.text, fontWeight: '800' },
});
