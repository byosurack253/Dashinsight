import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LineChart } from '@/components/charts';
import { Card, DateRangeBar, Header, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { earningsByDate, statsForRange } from '@/lib/analytics';
import { eachDate, formatRangeLabel, previousRange, weekdayShort } from '@/lib/dates';
import { hoursMinutes, money, pct } from '@/lib/format';
import { weeklyProfit } from '@/lib/profit';

export default function DashboardScreen() {
  const { data, range } = useApp();
  const stats = statsForRange(data, range);
  const previous = previousRange(range);
  const days = eachDate(range);
  const byDate = new Map(earningsByDate(data, range).map((item) => [item.date, item.total]));
  const chartDays = days.length <= 7 ? days : days.filter((_, index) => index % Math.ceil(days.length / 7) === 0);
  const values = chartDays.map((date) => byDate.get(date) ?? 0);
  const labels = chartDays.map((date) => (days.length <= 7 ? weekdayShort(date) : date.slice(5)));
  const baseShare = stats.totalEarnings ? (stats.basePay / stats.totalEarnings) * 100 : 0;
  const tipShare = stats.totalEarnings ? (stats.tips / stats.totalEarnings) * 100 : 0;
  const profit = weeklyProfit(data, range.end);

  return (
    <Screen>
      <Header title="Dashboard" />
      <DateRangeBar period="week" />
      {data.deliveries.length === 0 ? (
        <Text style={styles.empty}>No earnings yet. Import screenshots or scan an offer to start.</Text>
      ) : null}
      <LinearGradient colors={['#FF2A36', '#C4101C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <Text style={styles.heroLabel}>Total Earnings</Text>
        <Text style={styles.heroValue}>{money(stats.totalEarnings)}</Text>
        <Text style={styles.heroDelta}>
          {stats.earningsChangePct >= 0 ? '+' : ''}
          {pct(stats.earningsChangePct)} vs {formatRangeLabel(previous)}
        </Text>
      </LinearGradient>

      <View style={styles.statGrid}>
        <Stat label="Dash Time" value={hoursMinutes(stats.dashMinutes)} />
        <Stat label="Active Time" value={hoursMinutes(stats.activeMinutes)} />
        <Stat label="Deliveries" value={String(stats.deliveries)} />
        <Stat label="Offers" value={String(stats.offers)} />
        <Stat label="Acceptance Rate" value={pct(stats.acceptanceRate, 0)} />
        <Stat label="Completion Rate" value={pct(stats.completionRate, 0)} />
      </View>

      <Card>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Earnings Over Time</Text>
          <Text style={styles.muted}>Daily</Text>
        </View>
        <LineChart values={values.length ? values : [0]} labels={labels.length ? labels : ['']} />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Breakdown</Text>
        <Breakdown label="DoorDash base pay" value={stats.basePay} share={baseShare} color={colors.red} />
        <Breakdown label="Customer tips" value={stats.tips} share={tipShare} color={colors.green} />
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Earnings</Text>
          <Text style={styles.totalValue}>{money(stats.totalEarnings)}</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Hourly from active time</Text>
          <Text style={styles.totalValue}>{stats.activeMinutes ? money(stats.totalEarnings / (stats.activeMinutes / 60)) : '—'}</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Hourly from dash time</Text>
          <Text style={styles.totalValue}>{stats.dashMinutes ? money(stats.totalEarnings / (stats.dashMinutes / 60)) : '—'}</Text>
        </View>
      </Card>

      <Link href="/reports" asChild>
        <Pressable>
          <Card>
            <Text style={styles.totalLabel}>Weekly profit kept</Text>
            <Text style={styles.heroValue}>{money(profit.kept)}</Text>
            <Text style={styles.empty}>
              After {profit.milesRecorded ? `${profit.miles.toFixed(1)} miles` : 'miles not recorded'} and{' '}
              {profit.timeRecorded ? 'recorded time' : 'time not recorded'}. Tap to share the recap.
            </Text>
          </Card>
        </Pressable>
      </Link>
      <Link href="/scan-offer" asChild>
        <Pressable style={styles.importBtn}>
          <Text style={styles.importText}>Scan Offer · Pro</Text>
        </Pressable>
      </Link>
      <Link href="/import" asChild>
        <Pressable style={styles.liveBtn}>
          <Text style={styles.liveText}>Import Screenshots</Text>
        </Pressable>
      </Link>
      <Link href="/live-capture" asChild>
        <Pressable style={styles.liveBtn}>
          <Text style={styles.liveText}>Live Screen Capture · Pro</Text>
        </Pressable>
      </Link>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function Breakdown({
  label,
  value,
  share,
  color,
}: {
  label: string;
  value: number;
  share: number;
  color: string;
}) {
  return (
    <View style={styles.breakRow}>
      <View style={styles.rowBetween}>
        <Text style={styles.breakLabel}>{label}</Text>
        <Text style={styles.breakValue}>
          {money(value)}  {pct(share)}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.min(100, share)}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.lg,
    padding: 18,
  },
  heroLabel: { color: '#FFD6D8', fontSize: 13, fontWeight: '600' },
  heroValue: { color: colors.text, fontSize: 36, fontWeight: '800', marginTop: 4 },
  heroDelta: { color: colors.text, marginTop: 6, fontWeight: '600' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: {
    width: '31.5%',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 10,
  },
  statLabel: { color: colors.muted, fontSize: 11 },
  statValue: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 4 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 10 },
  muted: { color: colors.muted, fontSize: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakRow: { marginBottom: 12, gap: 6 },
  breakLabel: { color: colors.text, fontWeight: '600' },
  breakValue: { color: colors.text, fontWeight: '700' },
  track: { height: 8, backgroundColor: '#2A2A2A', borderRadius: 99, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 99 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  totalLabel: { color: colors.muted, fontWeight: '600' },
  totalValue: { color: colors.text, fontWeight: '800' },
  importBtn: {
    backgroundColor: colors.red,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  importText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  liveBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.card,
  },
  liveText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  empty: { color: colors.muted, lineHeight: 20 },
});
