import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, DateRangeBar, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { earningsByDate, statsForRange } from '@/lib/analytics';
import { eachDate, weekdayShort } from '@/lib/dates';
import { money, pct } from '@/lib/format';

export default function GoalsScreen() {
  const { data, range, updateGoals } = useApp();
  const stats = statsForRange(data, range);
  const [weeklyEarnings, setWeeklyEarnings] = useState(String(data.goals.weeklyEarnings));
  const [weeklyDeliveries, setWeeklyDeliveries] = useState(String(data.goals.weeklyDeliveries));
  const [costPerMile, setCostPerMile] = useState(String(data.goals.costPerMile ?? 0.67));
  const earningsPct = data.goals.weeklyEarnings ? (stats.totalEarnings / data.goals.weeklyEarnings) * 100 : 0;
  const deliveryPct = data.goals.weeklyDeliveries ? (stats.deliveries / data.goals.weeklyDeliveries) * 100 : 0;
  const byDate = new Map(earningsByDate(data, range).map((item) => [item.date, item.total]));
  const days = eachDate({ start: range.start, end: range.end }).slice(0, 7);

  return (
    <Screen>
      <Header title="Goals" back />
      <DateRangeBar period="week" />
      <Card>
        <Text style={styles.kicker}>Weekly Goal</Text>
        <Text style={styles.goal}>{money(data.goals.weeklyEarnings, 0)}</Text>
        <Text style={styles.progressLabel}>
          {money(stats.totalEarnings)} / {money(data.goals.weeklyEarnings, 0)}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, earningsPct)}%` }]} />
        </View>
        <Text style={styles.pct}>{pct(earningsPct)}</Text>
        {earningsPct >= 100 ? <Text style={styles.achieved}>Goal Achieved!</Text> : null}
      </Card>
      <Card>
        <Text style={styles.section}>Completed Deliveries</Text>
        <Text style={styles.progressLabel}>
          {stats.deliveries} / {data.goals.weeklyDeliveries}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, deliveryPct)}%`, backgroundColor: colors.green }]} />
        </View>
        <Text style={styles.pct}>{pct(deliveryPct)}</Text>
      </Card>
      <Card>
        <Text style={styles.section}>Daily Progress</Text>
        <View style={styles.days}>
          {days.map((date) => {
            const met = (byDate.get(date) ?? 0) >= data.goals.dailyEarnings;
            return (
              <View key={date} style={styles.day}>
                <View style={[styles.dot, met ? styles.dotMet : styles.dotOpen]}>
                  <Text style={styles.dotText}>{met ? '✓' : ''}</Text>
                </View>
                <Text style={styles.dayLabel}>{weekdayShort(date)}</Text>
              </View>
            );
          })}
        </View>
      </Card>
      <Card>
        <Text style={styles.section}>Edit goals</Text>
        <TextInput value={weeklyEarnings} onChangeText={setWeeklyEarnings} keyboardType="decimal-pad" style={styles.input} />
        <TextInput value={weeklyDeliveries} onChangeText={setWeeklyDeliveries} keyboardType="number-pad" style={styles.input} />
        <Text style={styles.section}>Cost per mile</Text>
        <TextInput value={costPerMile} onChangeText={setCostPerMile} keyboardType="decimal-pad" style={styles.input} />
        <PrimaryButton
          label="Save goals"
          onPress={() =>
            updateGoals({
              weeklyEarnings: Number(weeklyEarnings) || data.goals.weeklyEarnings,
              weeklyDeliveries: Number(weeklyDeliveries) || data.goals.weeklyDeliveries,
              dailyEarnings: data.goals.dailyEarnings,
              costPerMile: Number(costPerMile) >= 0 ? Number(costPerMile) : data.goals.costPerMile ?? 0.67,
            })
          }
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { color: colors.muted },
  goal: { color: colors.text, fontSize: 32, fontWeight: '800', marginVertical: 4 },
  progressLabel: { color: colors.text, fontWeight: '700', marginBottom: 8 },
  track: { height: 10, backgroundColor: '#2A2A2A', borderRadius: 99, overflow: 'hidden' },
  fill: { height: 10, backgroundColor: colors.red },
  pct: { color: colors.green, fontWeight: '800', marginTop: 8 },
  achieved: { color: colors.green, fontWeight: '800', marginTop: 6 },
  section: { color: colors.text, fontWeight: '800', marginBottom: 8 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 6 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dotMet: { backgroundColor: colors.green },
  dotOpen: { borderWidth: 2, borderColor: colors.muted },
  dotText: { color: '#062', fontWeight: '800' },
  dayLabel: { color: colors.muted, fontSize: 11 },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
});
