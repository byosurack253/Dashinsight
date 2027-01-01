import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { useAuth } from '@/context/AuthProvider';
import { exportAccountData } from '@/lib/storage';
import { writeExportToUserDestination } from '@/lib/storageExport';
import { recordsFromExport } from '@/lib/storageKeys';

async function readPickedFile(uri: string): Promise<string> {
  try {
    return await new File(uri).text();
  } catch {
    const response = await fetch(uri);
    if (!response.ok) throw new Error('Could not read the selected backup.');
    return response.text();
  }
}

export default function AccountScreen() {
  const { session, signOut } = useAuth();
  const { data, restoreDump } = useApp();
  const [message, setMessage] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [pendingDump, setPendingDump] = useState<Record<string, string> | null>(null);
  const occupied =
    data.deliveries.length > 0 || data.sessions.length > 0 || data.offers.length > 0 || data.sampleLoaded;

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

  async function pickBackup() {
    setMessage('');
    setConfirmRestore(false);
    setPendingDump(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets[0]?.uri) return;
      const parsed = JSON.parse(await readPickedFile(picked.assets[0].uri)) as unknown;
      setPendingDump(recordsFromExport(parsed));
      setConfirmRestore(true);
      setMessage('Review the backup, then confirm restore. This account is left unchanged until you confirm.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The selected backup could not be read.');
    }
  }

  async function confirmPendingRestore() {
    if (!pendingDump) return;
    setMessage('');
    try {
      if (occupied) {
        await exportRaw();
        setMessage(
          'This account already has earnings. Both originals were preserved: the current account was exported, and the selected backup was not written.',
        );
        setConfirmRestore(false);
        setPendingDump(null);
        return;
      }
      await restoreDump(pendingDump);
      setConfirmRestore(false);
      setPendingDump(null);
      setMessage('Restore finished. Custom destination goals were kept when this account had only goals.');
    } catch (error) {
      setConfirmRestore(false);
      setMessage(
        error instanceof Error
          ? `${error.message} Existing records were left unchanged.`
          : 'Restore did not finish. Existing records were left unchanged.',
      );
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
      <Pressable style={styles.button} onPress={() => void pickBackup()}>
        <Text style={styles.buttonText}>Restore from export</Text>
      </Pressable>
      {confirmRestore ? (
        <Pressable style={styles.button} onPress={() => void confirmPendingRestore()}>
          <Text style={styles.buttonText}>
            {occupied ? 'Confirm: keep both originals and export this account' : 'Confirm restore into this account'}
          </Text>
        </Pressable>
      ) : null}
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
