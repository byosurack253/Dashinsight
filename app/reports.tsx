import { Share, StyleSheet, Text } from 'react-native';
import { Card, DateRangeBar, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { formatRangeLabel } from '@/lib/dates';
import { hoursMinutes, money } from '@/lib/format';
import { dashDeltas } from '@/lib/analytics';
import { weeklyProfit, weeklyRecapText } from '@/lib/profit';

export default function ReportsScreen() {
  const { data, range } = useApp();
  const profit = weeklyProfit(data, range.end);
  const deltas = dashDeltas(data, profit.week);
  const possible = data.sessions.filter((session) => session.possibleDuplicate).length;

  async function shareRecap() {
    const message = weeklyRecapText(profit);
    try {
      await Share.share({ message, title: 'DashInsight weekly recap' });
    } catch {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
      }
    }
  }

  return (
    <Screen>
      <Header title="Weekly Profit" back />
      <DateRangeBar period="week" />
      <Card>
        <Text style={styles.title}>{formatRangeLabel(profit.week)}</Text>
        <Text style={styles.hero}>{money(profit.kept)}</Text>
        <Text style={styles.kicker}>Kept after miles and time</Text>
        <Text style={styles.line}>Earnings {money(profit.earnings)}</Text>
        {deltas.map((item) => (
          <Text key={item.dashKey} style={styles.line}>
            Dash {item.date} accepted {money(item.acceptedTotal)}; deliveries {money(item.deliveryTotal)}; delta{' '}
            {money(item.delta)}
          </Text>
        ))}
        {possible ? <Text style={styles.line}>Possible duplicates flagged for review: {possible}</Text> : null}
        <Text style={styles.line}>
          Miles {profit.milesRecorded ? profit.miles.toFixed(1) : 'not recorded'}
        </Text>
        <Text style={styles.line}>
          Mileage cost {money(profit.mileageCost)} at {money(profit.costPerMile)} per mile
        </Text>
        <Text style={styles.line}>Deliveries {profit.deliveries}</Text>
        <Text style={styles.line}>Time {profit.timeRecorded ? hoursMinutes(profit.activeMinutes) : 'not recorded'}</Text>
        <Text style={styles.line}>
          Kept per hour {profit.timeRecorded ? money(profit.keptPerHour) : 'needs recorded time'}
        </Text>
        <Text style={styles.note}>
          This number uses only this account's orders on this device. Mileage cost is miles times the cost per mile in Goals. DashInsight does not accept orders.
        </Text>
      </Card>
      <PrimaryButton label="Share weekly recap" onPress={() => void shareRecap()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', fontSize: 18, marginBottom: 8 },
  hero: { color: colors.text, fontWeight: '800', fontSize: 36, marginBottom: 4 },
  kicker: { color: colors.muted, marginBottom: 10 },
  line: { color: colors.text, marginBottom: 4 },
  note: { color: colors.muted, marginTop: 8, lineHeight: 18 },
});
