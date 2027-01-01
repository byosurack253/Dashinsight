import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useAuth } from '@/context/AuthProvider';
import { exportAccountData } from '@/lib/storage';
import { writeExportToUserDestination } from '@/lib/storageExport';

export default function AccountScreen() {
  const { session, signOut } = useAuth();
  const [message, setMessage] = useState('');

  async function exportRaw() {
    if (!session) return;
    setMessage('');
    try {
      const dump = await exportAccountData(session.accountId);
      await writeExportToUserDestination(
        `dashinsight-${session.accountId}-export.json`,
        JSON.stringify({ accountId: session.accountId, exportedAt: new Date().toISOString(), records: dump }, null, 2),
      );
      setMessage('Export saved to the destination you selected.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Export did not finish.');
    }
  }

  return (
    <Screen>
      <Header title="Account" back />
      <Card>
        <Text style={styles.label}>Signed in with {session?.provider ?? 'none'}</Text>
        <Text style={styles.value}>{session?.email || 'No email on this account'}</Text>
        <Text style={styles.note}>Earnings for this account stay on this device.</Text>
      </Card>
      <Pressable style={styles.button} onPress={() => void exportRaw()}>
        <Text style={styles.buttonText}>Export raw account records</Text>
      </Pressable>
      {message ? <Text style={styles.note}>{message}</Text> : null}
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
