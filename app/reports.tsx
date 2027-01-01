import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform, StyleSheet, Text } from 'react-native';
import { ProGate } from '@/components/ProGate';
import { Card, DateRangeBar, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { completedInRange, statsForRange } from '@/lib/analytics';
import { endOfWeek, formatRangeLabel, startOfWeek } from '@/lib/dates';
import { hoursMinutes, money } from '@/lib/format';

export default function ReportsScreen() {
  return (
    <ProGate title="Weekly Profit Reports" feature="Weekly profit reports">
      <ReportsBody />
    </ProGate>
  );
}

function ReportsBody() {
  const { data, range } = useApp();
  const week = { start: startOfWeek(range.end), end: endOfWeek(range.end) };
  const stats = statsForRange(data, week);
  const rows = completedInRange(data, week);
  const perDelivery = stats.deliveries ? stats.totalEarnings / stats.deliveries : 0;
  const activeHours = stats.activeMinutes / 60;
  const hourly = activeHours > 0 ? stats.totalEarnings / activeHours : 0;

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
      link.download = `dashinsight-week-${week.start}-to-${week.end}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
    const path = `${FileSystem.cacheDirectory}dashinsight-week-report.csv`;
    await FileSystem.writeAsStringAsync(path, csv);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(path);
    }
  }

  return (
    <Screen>
      <Header title="Weekly Profit Reports" back />
      <DateRangeBar period="week" />
      <Card>
        <Text style={styles.title}>{formatRangeLabel(week)}</Text>
        <Text style={styles.line}>Weekly profit {money(stats.totalEarnings)}</Text>
        <Text style={styles.line}>DoorDash Pay {money(stats.basePay)}</Text>
        <Text style={styles.line}>Customer Tips {money(stats.tips)}</Text>
        <Text style={styles.line}>Deliveries {stats.deliveries}</Text>
        <Text style={styles.line}>Profit per delivery {money(perDelivery)}</Text>
        <Text style={styles.line}>Active time {hoursMinutes(stats.activeMinutes)}</Text>
        <Text style={styles.line}>Profit per active hour {money(hourly)}</Text>
        <Text style={styles.line}>Previous week {money(stats.previousEarnings)}</Text>
        <Text style={styles.note}>
          Profit here is earnings stored on this device: DoorDash pay plus tips. DashInsight does not track expenses. Nothing is uploaded.
        </Text>
      </Card>
      <PrimaryButton label="Export weekly CSV" onPress={exportCsv} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', fontSize: 18, marginBottom: 8 },
  line: { color: colors.text, marginBottom: 4 },
  note: { color: colors.muted, marginTop: 8, lineHeight: 18 },
});
