import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { clockLabel, hoursMinutes, money } from '@/lib/format';

function hourly(total: number, minutes: number): string {
  if (!minutes) return 'needs recorded time';
  return money(total / (minutes / 60));
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useApp();
  const order = data.deliveries.find((item) => item.id === id);
  const session = order?.dashKey ? data.sessions.find((item) => item.dashKey === order.dashKey) : undefined;
  const dashOrders = order?.dashKey ? data.deliveries.filter((item) => item.dashKey === order.dashKey) : order ? [order] : [];
  const deliverySum = dashOrders.reduce((sum, item) => sum + item.total, 0);
  const dashTotal = session?.total ?? deliverySum;
  const dashDelta = session?.total !== undefined ? Math.round((session.total - deliverySum) * 100) / 100 : 0;
  const dashBase = session?.basePay ?? dashOrders.reduce((sum, item) => sum + item.basePay, 0);
  const dashTips = session?.tip ?? dashOrders.reduce((sum, item) => sum + item.tip, 0);
  const activeMinutes = session?.activeMinutes || order?.minutes || 0;
  const dashMinutes = session?.dashMinutes || 0;

  return (
    <Screen>
      <Header title="Order" back />
      <Card>
        {order ? (
          <>
            <Text style={styles.merchant}>{order.merchant}</Text>
            <Text style={styles.meta}>
              {order.date} · {clockLabel(order.startTime || order.time)}
              {order.endTime ? `–${clockLabel(order.endTime)}` : ''}
            </Text>
            <Text style={styles.line}>DoorDash base pay {order.basePay ? money(order.basePay) : 'not listed separately'}</Text>
            <Text style={styles.line}>Customer tips {order.tip ? money(order.tip) : 'not listed separately'}</Text>
            <Text style={styles.total}>{money(order.total)}</Text>
            <Text style={styles.line}>Hourly from active time {hourly(order.total, order.minutes || 0)}</Text>
            <Text style={styles.line}>Hourly from dash time {hourly(order.total, dashMinutes)}</Text>
            <Text style={styles.meta}>
              {order.status} · {order.source}
            </Text>
          </>
        ) : (
          <Text style={styles.meta}>Order not found.</Text>
        )}
      </Card>
      {order ? (
        <Card>
          <Text style={styles.section}>Dash breakdown</Text>
          <Text style={styles.line}>DoorDash base pay {dashBase ? money(dashBase) : 'not listed separately'}</Text>
          <Text style={styles.line}>Customer tips {dashTips ? money(dashTips) : 'not listed separately'}</Text>
          <Text style={styles.line}>Total {money(dashTotal)}</Text>
          {session?.possibleDuplicate ? <Text style={styles.line}>Possible duplicate flagged for review.</Text> : null}
          {dashDelta !== 0 ? (
            <Text style={styles.line}>
              Accepted dash total {money(dashTotal)}; delivery sum {money(deliverySum)}; delta {money(dashDelta)}
            </Text>
          ) : null}
          <Text style={styles.line}>Active time {activeMinutes ? hoursMinutes(activeMinutes) : 'not recorded'}</Text>
          <Text style={styles.line}>Dash time {dashMinutes ? hoursMinutes(dashMinutes) : 'not recorded'}</Text>
          <Text style={styles.line}>Hourly from active time {hourly(dashTotal, activeMinutes)}</Text>
          <Text style={styles.line}>Hourly from dash time {hourly(dashTotal, dashMinutes)}</Text>
          {dashOrders.map((item) => (
            <Text key={item.id} style={styles.line}>
              {item.merchant} {money(item.total)}
              {item.basePay || item.tip ? ` · base ${money(item.basePay)} · tip ${money(item.tip)}` : ''}
            </Text>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  merchant: { color: colors.text, fontSize: 22, fontWeight: '800' },
  meta: { color: colors.muted, marginTop: 6 },
  line: { color: colors.text, marginTop: 10 },
  total: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 12 },
  section: { color: colors.text, fontWeight: '800', marginBottom: 4 },
});
