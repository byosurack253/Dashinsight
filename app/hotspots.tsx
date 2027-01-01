import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { HotspotMap } from '@/components/HotspotMap';
import { ProGate } from '@/components/ProGate';
import { Card, Header, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { useAuth } from '@/context/AuthProvider';
import {
  fetchHotspots,
  orderTimestamp,
  readHotspotOptIn,
  shareHotspotReport,
  writeHotspotOptIn,
  type HotspotSummary,
} from '@/lib/hotspots';

export default function HotspotsScreen() {
  return (
    <ProGate title="Hotspots" feature="Live hotspots">
      <HotspotsBody />
    </ProGate>
  );
}

function HotspotsBody() {
  const { session } = useAuth();
  const { data } = useApp();
  const [optIn, setOptIn] = useState(false);
  const [area, setArea] = useState('');
  const [hotspots, setHotspots] = useState<HotspotSummary[]>([]);
  const [status, setStatus] = useState('Loading live hotspots.');
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    const result = await fetchHotspots();
    if (!result.ok) {
      setHotspots([]);
      setStatus(result.reason);
      return;
    }
    setHotspots(result.hotspots);
    setStatus(result.hotspots.length ? 'Live hotspots from anonymous recent reports.' : 'No shared reports in the last 3 hours.');
  }, []);

  useEffect(() => {
    if (!session) return;
    readHotspotOptIn(session.accountId).then(setOptIn).catch(() => setOptIn(false));
    void refresh();
    const timer = setInterval(() => void refresh(), 20000);
    return () => clearInterval(timer);
  }, [session, refresh]);

  async function toggle(next: boolean) {
    if (!session) return;
    setOptIn(next);
    await writeHotspotOptIn(session.accountId, next);
    setMessage(next ? 'Sharing is on. Only an area, a rounded time, and a rounded location are sent.' : 'Sharing is off. New orders stay on this device.');
  }

  async function shareRecent() {
    setMessage('');
    if (!optIn) {
      setMessage('Turn on sharing before sending a report.');
      return;
    }
    const recent = data.deliveries[0];
    const occurredAt = recent ? orderTimestamp(recent.date, recent.time) : new Date().toISOString();
    const result = await shareHotspotReport(area, occurredAt);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    setArea('');
    setMessage('Anonymous area report shared.');
    await refresh();
  }

  return (
    <Screen>
      <Header title="Hotspots" back />
      <Text style={styles.copy}>
        The live map uses opted-in anonymous reports. DashInsight does not show another driver's name, account, or exact route.
      </Text>
      <HotspotMap hotspots={hotspots} />
      <Card>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Share anonymous recent orders</Text>
            <Text style={styles.copy}>Off until you turn it on. Street addresses are not accepted.</Text>
          </View>
          <Switch value={optIn} onValueChange={(value) => void toggle(value)} trackColor={{ true: colors.red, false: colors.border }} />
        </View>
      </Card>
      {optIn ? (
        <Card>
          <Text style={styles.label}>Area or neighborhood</Text>
          <TextInput
            value={area}
            onChangeText={setArea}
            placeholder="Downtown, Midtown, campus"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          <Pressable style={styles.button} onPress={() => void shareRecent()}>
            <Text style={styles.buttonText}>Share this area</Text>
          </Pressable>
        </Card>
      ) : null}
      <Text style={styles.status}>{status}</Text>
      {hotspots.map((spot) => (
        <Card key={spot.area}>
          <Text style={styles.title}>{spot.area}</Text>
          <Text style={styles.copy}>
            {spot.recentOrderCount} recent {spot.recentOrderCount === 1 ? 'order' : 'orders'} · {spot.freshness}
          </Text>
        </Card>
      ))}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  copy: { color: colors.muted, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: colors.text, fontWeight: '800', fontSize: 16 },
  label: { color: colors.muted, marginBottom: 6 },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  button: {
    backgroundColor: colors.red,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonText: { color: colors.text, fontWeight: '800' },
  status: { color: colors.text, fontWeight: '700' },
  message: { color: colors.text, lineHeight: 20 },
});
