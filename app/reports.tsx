import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform, StyleSheet, Text } from 'react-native';
import { Card, DateRangeBar, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { completedInRange, statsForRange } from '@/lib/analytics';
import { formatRangeLabel } from '@/lib/dates';
import { money } from '@/lib/format';

export default function ReportsScreen() {
  const { data, range } = useApp();
  const stats = statsForRange(data, range);
  const rows = completedInRange(data, range);

  async function exportCsv() {
    const header = 'date,time,merchant,basePay,tip,total,status';
    const body = rows
      .map((row) => [row.date, row.time, row.merchant, row.basePay, row.tip, row.total, row.status].join(','))
      .join('\n');
    const csv = `${header}\n${body}\n`;
    if (Platform.OS === 'web') {
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dashinsight-${range.start}-to-${range.end}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
    const path = `${FileSystem.cacheDirectory}dashinsight-report.csv`;
    await FileSystem.writeAsStringAsync(path, csv);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(path);
    }
  }

  return (
    <Screen>
      <Header title="Reports & Exports" back />
      <DateRangeBar />
      <Card>
        <Text style={styles.title}>{formatRangeLabel(range)}</Text>
        <Text style={styles.line}>Total earnings {money(stats.totalEarnings)}</Text>
        <Text style={styles.line}>DoorDash Pay {money(stats.basePay)}</Text>
        <Text style={styles.line}>Customer Tips {money(stats.tips)}</Text>
        <Text style={styles.line}>Deliveries {stats.deliveries}</Text>
        <Text style={styles.note}>Reports stay on this device. Nothing is uploaded.</Text>
      </Card>
      <PrimaryButton label="Export CSV" onPress={exportCsv} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', fontSize: 18, marginBottom: 8 },
  line: { color: colors.text, marginBottom: 4 },
  note: { color: colors.muted, marginTop: 8 },
});
