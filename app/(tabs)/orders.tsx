import { Link } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, DateRangeBar, Header, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { statsForRange } from '@/lib/analytics';
import { formatDayHeading, inRange } from '@/lib/dates';
import { clockLabel, money, pct } from '@/lib/format';

export default function OrdersScreen() {
  const { data, range } = useApp();
  const stats = statsForRange(data, range);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [merchant, setMerchant] = useState('');
  const [minTip, setMinTip] = useState('');
  const [status, setStatus] = useState<'all' | 'completed' | 'cancelled'>('all');

  const orders = useMemo(() => {
    return data.deliveries
      .filter((item) => inRange(item.date, range))
      .filter((item) => (status === 'all' ? true : item.status === status))
      .filter((item) => item.merchant.toLowerCase().includes(merchant.trim().toLowerCase()))
      .filter((item) => (minTip ? item.tip >= Number(minTip) : true))
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [data.deliveries, range, merchant, minTip, status]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof orders>();
    for (const order of orders) {
      const list = map.get(order.date) ?? [];
      list.push(order);
      map.set(order.date, list);
    }
    return [...map.entries()];
  }, [orders]);

  return (
    <Screen>
      <Header
        title="Orders"
        right={
          <Pressable onPress={() => setFiltersOpen((value) => !value)}>
            <Text style={styles.filterBtn}>Filters</Text>
          </Pressable>
        }
      />
      <DateRangeBar />
      {filtersOpen ? (
        <Card>
          <TextInput
            placeholder="Merchant"
            placeholderTextColor={colors.muted}
            value={merchant}
            onChangeText={setMerchant}
            style={styles.input}
          />
          <TextInput
            placeholder="Minimum tip"
            placeholderTextColor={colors.muted}
            value={minTip}
            onChangeText={setMinTip}
            keyboardType="decimal-pad"
            style={styles.input}
          />
          <View style={styles.statusRow}>
            {(['all', 'completed', 'cancelled'] as const).map((item) => (
              <Pressable key={item} onPress={() => setStatus(item)} style={[styles.chip, status === item && styles.chipActive]}>
                <Text style={styles.chipText}>{item}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
      <View style={styles.summary}>
        <Summary label="Deliveries" value={String(stats.deliveries)} />
        <Summary label="Offers" value={String(stats.offers)} />
        <Summary label="Acceptance" value={pct(stats.acceptanceRate, 0)} />
      </View>
      {grouped.map(([date, items]) => (
        <View key={date} style={{ gap: 8 }}>
          <Text style={styles.day}>{formatDayHeading(date)}</Text>
          {items.map((order) => (
            <Link key={order.id} href={`/order/${order.id}`} asChild>
              <Pressable>
                <Card style={styles.orderCard}>
                  <View style={styles.orderTop}>
                    <Text style={styles.time}>{clockLabel(order.time)}</Text>
                    <Text style={styles.amount}>{money(order.total)}</Text>
                  </View>
                  <Text style={styles.merchant}>{order.merchant}</Text>
                  <Text style={styles.meta}>
                    {money(order.basePay)} Dash Pay · {money(order.tip)} Tip
                    {order.status === 'cancelled' ? ' · Cancelled' : ''}
                    {order.dashKey && data.sessions.some((session) => session.dashKey === order.dashKey && session.possibleDuplicate)
                      ? ' · Possible duplicate'
                      : ''}
                  </Text>
                </Card>
              </Pressable>
            </Link>
          ))}
        </View>
      ))}
    </Screen>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  filterBtn: { color: colors.red, fontWeight: '700' },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  statusRow: { flexDirection: 'row', gap: 8 },
  chip: { backgroundColor: colors.cardAlt, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6 },
  chipActive: { backgroundColor: colors.red },
  chipText: { color: colors.text, textTransform: 'capitalize', fontSize: 12, fontWeight: '700' },
  summary: { flexDirection: 'row', gap: 8 },
  summaryItem: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: 10 },
  summaryLabel: { color: colors.muted, fontSize: 12 },
  summaryValue: { color: colors.text, fontWeight: '800', fontSize: 18, marginTop: 4 },
  day: { color: colors.muted, fontWeight: '700', marginTop: 6 },
  orderCard: { paddingVertical: 12 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: colors.muted, fontSize: 12 },
  amount: { color: colors.text, fontWeight: '800' },
  merchant: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 4 },
  meta: { color: colors.muted, marginTop: 4, fontSize: 12 },
});
