import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { clockLabel, money } from '@/lib/format';

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useApp();
  const order = data.deliveries.find((item) => item.id === id);

  return (
    <Screen>
      <Header title="Order" back />
      <Card>
        {order ? (
          <>
            <Text style={styles.merchant}>{order.merchant}</Text>
            <Text style={styles.meta}>
              {order.date} · {clockLabel(order.time)}
            </Text>
            <Text style={styles.line}>DoorDash Pay {money(order.basePay)}</Text>
            <Text style={styles.line}>Customer Tip {money(order.tip)}</Text>
            <Text style={styles.total}>{money(order.total)}</Text>
            <Text style={styles.meta}>
              {order.status} · {order.source}
            </Text>
          </>
        ) : (
          <Text style={styles.meta}>Order not found.</Text>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  merchant: { color: colors.text, fontSize: 22, fontWeight: '800' },
  meta: { color: colors.muted, marginTop: 6 },
  line: { color: colors.text, marginTop: 10 },
  total: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 12 },
});
