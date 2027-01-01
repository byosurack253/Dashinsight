import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Card, PrimaryButton, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { emptyData } from '@/lib/seed';
import { previewLegacyRecord, type Read } from '@/lib/storage';
import { writeExportToUserDestination } from '@/lib/storageExport';

export function StorageGate({
  read,
  accountId,
  onRetry,
  onMigrate,
  onRecover,
  onExport,
}: {
  read: Read | { status: 'loading' };
  accountId: string;
  onRetry: () => void;
  onMigrate: () => Promise<void>;
  onRecover: () => Promise<void>;
  onExport: () => Promise<Record<string, string>>;
}) {
  const [message, setMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const preview = read.status === 'legacy' ? previewLegacyRecord(read.raw) : null;

  async function exportRaw() {
    setMessage('');
    try {
      const dump = await onExport();
      await writeExportToUserDestination(
        `dashinsight-${accountId}-export.json`,
        JSON.stringify({ accountId, exportedAt: new Date().toISOString(), records: dump }, null, 2),
      );
      setMessage('Export saved to the destination you selected.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Export did not finish.');
    }
  }

  return (
    <Screen>
      <Text style={styles.title}>Earnings storage</Text>
      {read.status === 'loading' ? <Text style={styles.copy}>Loading this account’s earnings…</Text> : null}
      {read.status === 'unavailable' ? (
        <Card>
          <Text style={styles.copy}>Storage is unavailable. Existing records were left unchanged.</Text>
          <PrimaryButton label="Retry" onPress={onRetry} />
        </Card>
      ) : null}
      {read.status === 'legacy' ? (
        <Card>
          <Text style={styles.copy}>
            This account still has an unversioned record. DashInsight will not migrate it automatically.
          </Text>
          {preview?.ok ? (
            <>
              <Text style={styles.copy}>
                Preview: {preview.data.deliveries.length} deliveries, {preview.data.sessions.length} dashes,{' '}
                {preview.data.offers.length} offers.
              </Text>
              <PrimaryButton label="Migrate this account" onPress={() => void onMigrate()} />
            </>
          ) : (
            <Text style={styles.copy}>This legacy record did not pass schema validation and stays protected.</Text>
          )}
        </Card>
      ) : null}
      {read.status === 'corrupt' ? (
        <Card>
          <Text style={styles.copy}>
            This account’s record is unreadable. Resetting archives the exact original first and keeps the three most
            recent archives. Older archives rotate off after that.
          </Text>
          {!confirmReset ? (
            <PrimaryButton label="Review reset" onPress={() => setConfirmReset(true)} />
          ) : (
            <PrimaryButton
              label="Confirm reset after archive"
              onPress={() => {
                void onRecover().catch((error) => {
                  setMessage(error instanceof Error ? error.message : 'Reset did not finish.');
                });
              }}
            />
          )}
        </Card>
      ) : null}
      {read.status === 'sample' || read.status === 'unsupported' || read.status === 'conflict' ? (
        <Card>
          <Text style={styles.copy}>
            {read.status === 'sample'
              ? 'Sample data is protected and cannot be edited.'
              : read.status === 'conflict'
                ? 'This account’s history split across storage slots. Writes stay blocked.'
                : 'This record uses an unsupported version and stays read-only.'}
          </Text>
        </Card>
      ) : null}
      {read.status !== 'loading' && read.status !== 'missing' ? (
        <Pressable onPress={() => void exportRaw()} style={styles.secondary}>
          <Text style={styles.secondaryText}>Export raw account records</Text>
        </Pressable>
      ) : null}
      {message ? <Text style={styles.copy}>{message}</Text> : null}
    </Screen>
  );
}

export function emptyRecoveryData() {
  return emptyData();
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', fontSize: 22, marginBottom: 12 },
  copy: { color: colors.muted, lineHeight: 20, marginBottom: 12 },
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.card,
  },
  secondaryText: { color: colors.text, fontWeight: '800' },
});
