import { StyleSheet, Text, View } from 'react-native';
import { Card, DateRangeBar, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { tipInsights } from '@/lib/analytics';
import { money, pct } from '@/lib/format';

export default function TipInsightsScreen() {
  const { data, range } = useApp();
  const insights = tipInsights(data, range);

  return (
    <Screen>
      <Header title="Tip Insights" back />
      <DateRangeBar />
      <Card>
        <Text style={styles.kicker}>Customer Tips</Text>
        <Text style={styles.total}>{money(insights.totalTips)}</Text>
        <Text style={styles.meta}>
          Avg tip {money(insights.avgTip)} · {pct(insights.tipShare)} of earnings
        </Text>
      </Card>
      <Card>
        <Text style={styles.section}>Tip distribution</Text>
        {insights.buckets.map((bucket) => (
          <View key={bucket.label} style={styles.row}>
            <Text style={styles.label}>{bucket.label}</Text>
            <Text style={styles.value}>{bucket.count}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <Text style={styles.section}>High tippers</Text>
        {insights.highTippers.map((row) => (
          <View key={row.merchant} style={styles.row}>
            <Text style={styles.label}>{row.merchant}</Text>
            <Text style={styles.value}>{money(row.avgTip)} avg</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { color: colors.muted },
  total: { color: colors.text, fontSize: 32, fontWeight: '800', marginVertical: 4 },
  meta: { color: colors.muted },
  section: { color: colors.text, fontWeight: '800', marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  label: { color: colors.text },
  value: { color: colors.text, fontWeight: '700' },
});
