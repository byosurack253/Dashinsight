import { StyleSheet, Text, View } from 'react-native';
import { Card, DateRangeBar, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { statsForRange } from '@/lib/analytics';
import { hoursMinutes, money } from '@/lib/format';

export default function TimeOptimizationScreen() {
  const { data, range } = useApp();
  const stats = statsForRange(data, range);
  const dashHours = stats.dashMinutes / 60;
  const activeHours = stats.activeMinutes / 60;
  const perDash = dashHours ? stats.totalEarnings / dashHours : 0;
  const perActive = activeHours ? stats.totalEarnings / activeHours : 0;
  const utilization = stats.dashMinutes ? (stats.activeMinutes / stats.dashMinutes) * 100 : 0;

  return (
    <Screen>
      <Header title="Time Optimization" back />
      <DateRangeBar />
      <Card>
        <Row label="Dash Time" value={hoursMinutes(stats.dashMinutes)} />
        <Row label="Active Time" value={hoursMinutes(stats.activeMinutes)} />
        <Row label="Active utilization" value={`${utilization.toFixed(0)}%`} />
        <Row label="Earnings / dash hour" value={money(perDash)} />
        <Row label="Earnings / active hour" value={money(perActive)} />
      </Card>
      <Card>
        <Text style={styles.copy}>
          Active time is the portion of a dash spent on deliveries. A higher active rate usually means less waiting between offers. Use Peak Times to pick windows with stronger hourly earnings.
        </Text>
      </Card>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  label: { color: colors.muted },
  value: { color: colors.text, fontWeight: '800' },
  copy: { color: colors.muted, lineHeight: 20 },
});
