import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, DateRangeBar, Header, SampleBanner, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { merchantRows } from '@/lib/analytics';
import { money } from '@/lib/format';
import type { MerchantSort } from '@/lib/types';

export default function MerchantsScreen() {
  const { data, range } = useApp();
  const [sort, setSort] = useState<MerchantSort>('earnings');
  const rows = merchantRows(data, range, sort);

  return (
    <Screen>
      <Header title="Merchants" />
      <DateRangeBar />
      <SampleBanner />
      <View style={styles.sortRow}>
        {(
          [
            ['earnings', 'By Earnings'],
            ['deliveries', 'By Deliveries'],
            ['tip', 'By Tip'],
          ] as const
        ).map(([value, label]) => (
          <Pressable key={value} onPress={() => setSort(value)} style={[styles.chip, sort === value && styles.chipActive]}>
            <Text style={styles.chipText}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {rows.map((row, index) => (
        <Card key={row.merchant} style={styles.row}>
          <View style={styles.rank}>
            <Text style={styles.rankText}>{index + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{row.merchant}</Text>
            <Text style={styles.meta}>
              {row.deliveries} deliveries · {money(row.avg)} avg
            </Text>
          </View>
          <Text style={styles.amount}>{sort === 'tip' ? money(row.avgTip) : money(row.earnings)}</Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sortRow: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, backgroundColor: colors.card, borderRadius: radius.pill, paddingVertical: 8, alignItems: 'center' },
  chipActive: { backgroundColor: colors.red },
  chipText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { color: colors.red, fontWeight: '800' },
  name: { color: colors.text, fontWeight: '700', fontSize: 16 },
  meta: { color: colors.muted, marginTop: 2, fontSize: 12 },
  amount: { color: colors.text, fontWeight: '800' },
});
