import { StyleSheet, Text, View } from 'react-native';
import { BarChart } from '@/components/charts';
import { Card, DateRangeBar, Header, PeriodTabs, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { earningsByDate, statsForRange } from '@/lib/analytics';
import { eachDate, formatRangeLabel, previousRange, weekdayShort } from '@/lib/dates';
import { money, pct } from '@/lib/format';

export default function EarningsScreen() {
  const { data, range, period, setPeriod } = useApp();
  const stats = statsForRange(data, range);
  const previous = previousRange(range);
  const days = eachDate(range);
  const byDate = new Map(earningsByDate(data, range).map((item) => [item.date, item.total]));
  const chartDays = days.length <= 12 ? days : days.filter((_, index) => index % Math.ceil(days.length / 8) === 0);
  const values = chartDays.map((date) => byDate.get(date) ?? 0);
  const labels = chartDays.map((date) => (days.length <= 7 ? weekdayShort(date) : date.slice(5)));
  const dayCount = Math.max(days.length, 1);
  const perDay = stats.totalEarnings / dayCount;
  const perHour = stats.activeMinutes ? stats.totalEarnings / (stats.activeMinutes / 60) : 0;
  const perDashHour = stats.dashMinutes ? stats.totalEarnings / (stats.dashMinutes / 60) : 0;
  const splitListed = stats.basePay > 0 || stats.tips > 0;
  const perDelivery = stats.deliveries ? stats.totalEarnings / stats.deliveries : 0;

  return (
    <Screen>
      <Header title="Earnings" />
      <DateRangeBar />
      <PeriodTabs value={period} onChange={setPeriod} />
      <Card>
        <Text style={styles.kicker}>Total Earnings</Text>
        <Text style={styles.total}>{money(stats.totalEarnings)}</Text>
        <Text style={styles.delta}>
          {stats.earningsChangePct >= 0 ? '+' : ''}
          {pct(stats.earningsChangePct)} vs {formatRangeLabel(previous)}
        </Text>
        <Row label="DoorDash base pay" value={splitListed ? money(stats.basePay) : 'Not listed separately'} />
        <Row label="Customer tips" value={splitListed ? money(stats.tips) : 'Not listed separately'} />
        <Row label="Total" value={money(stats.totalEarnings)} bold />
        <Row label="Hourly from active time" value={stats.activeMinutes ? money(perHour) : 'Needs active time'} />
        <Row label="Hourly from dash time" value={stats.dashMinutes ? money(perDashHour) : 'Needs dash time'} />
      </Card>
      <Card>
        <BarChart values={values.length ? values : [0]} labels={labels.length ? labels : ['']} />
      </Card>
      <Card>
        <Text style={styles.section}>Averages</Text>
        <View style={styles.avgRow}>
          <Avg label="Per Day" value={money(perDay)} />
          <Avg label="Per Hour (Active)" value={money(perHour)} />
          <Avg label="Per Delivery" value={money(perDelivery)} />
        </View>
      </Card>
    </Screen>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.bold]}>{value}</Text>
    </View>
  );
}

function Avg({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.avgLabel}>{label}</Text>
      <Text style={styles.avgValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { color: colors.muted, fontSize: 13 },
  total: { color: colors.text, fontSize: 34, fontWeight: '800', marginVertical: 4 },
  delta: { color: colors.green, fontWeight: '700', marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  rowLabel: { color: colors.muted },
  rowValue: { color: colors.text, fontWeight: '700' },
  bold: { color: colors.text, fontWeight: '800' },
  section: { color: colors.text, fontWeight: '700', marginBottom: 12 },
  avgRow: { flexDirection: 'row', gap: 8 },
  avgLabel: { color: colors.muted, fontSize: 12 },
  avgValue: { color: colors.text, fontWeight: '800', marginTop: 4 },
});
