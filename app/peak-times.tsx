import { StyleSheet, Text, View } from 'react-native';
import { Heatmap } from '@/components/charts';
import { Card, DateRangeBar, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { bestTimeWindows, hourlyHeatmap } from '@/lib/analytics';
import { money } from '@/lib/format';

export default function PeakTimesScreen() {
  const { data, range } = useApp();
  const heat = hourlyHeatmap(data, range);
  const best = bestTimeWindows(data, range);

  return (
    <Screen>
      <Header title="Peak Times" back />
      <DateRangeBar />
      <Card>
        <Text style={styles.title}>Average Earnings by Hour</Text>
        <Heatmap days={heat.days} hours={heat.hours} grid={heat.grid} />
      </Card>
      <Card>
        <Text style={styles.title}>Best Times to Dash</Text>
        {best.map((item, index) => (
          <View key={item.label} style={styles.row}>
            <Text style={styles.rank}>{index + 1}</Text>
            <Text style={styles.label}>{item.label}</Text>
            <Text style={styles.value}>{money(item.perHour)}/hr</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', marginBottom: 12, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rank: { color: colors.red, fontWeight: '800', width: 18 },
  label: { color: colors.text, flex: 1, fontWeight: '600' },
  value: { color: colors.text, fontWeight: '800' },
});
