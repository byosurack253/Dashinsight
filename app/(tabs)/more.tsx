import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useEntitlement } from '@/context/EntitlementProvider';

const ITEMS = [
  { href: '/account', title: 'Account', copy: 'See the signed-in account or sign out.', icon: 'person-outline', pro: false },
  { href: '/pro', title: 'DashInsight Pro', copy: '$7.99 a month or $59.99 a year. 7-day trial. No ads.', icon: 'star-outline', pro: false },
  { href: '/hotspots', title: 'Hotspots', copy: 'See anonymous recent order areas. Sharing is opt-in.', icon: 'flame-outline', pro: false },
  { href: '/peak-times', title: 'Peak Times', copy: 'Find your best days and peak earning hours.', icon: 'time-outline', pro: false },
  { href: '/goals', title: 'Goals & Progress', copy: 'Track weekly goals and completed deliveries.', icon: 'flag-outline', pro: false },
  { href: '/tips', title: 'Tip Insights', copy: 'Analyze tips, tip rate, and high tippers.', icon: 'cash-outline', pro: false },
  { href: '/time', title: 'Time Optimization', copy: 'See dash time, active time, and hourly pace.', icon: 'speedometer-outline', pro: false },
  { href: '/reports', title: 'Weekly Profit Reports', copy: 'Weekly profit, tips, and hourly pace. Pro.', icon: 'document-text-outline', pro: true },
  { href: '/scan-offer', title: 'Scan Offer', copy: 'Photograph a live offer and score the deal. Pro.', icon: 'camera-outline', pro: true },
  { href: '/import', title: 'Import Screenshots', copy: 'Pick screenshots and extract earnings with OCR.', icon: 'images-outline', pro: false },
  { href: '/live-capture', title: 'Live Screen Capture', copy: 'Android screen share and OCR. Pro. iPhone uses import.', icon: 'phone-portrait-outline', pro: true },
] as const;

export default function MoreScreen() {
  const { isPro } = useEntitlement();
  return (
    <Screen>
      <Header title="More" />
      <Text style={styles.tagline}>Know Your Dash. Maximize Every Mile.</Text>
      <Text style={styles.plan}>{isPro ? 'Pro is on. No ads.' : 'Free plan. Dashboard, orders, and screenshot import stay available. No ads.'}</Text>
      {ITEMS.map((item) => (
        <Link key={item.href} href={item.href} asChild>
          <Pressable>
            <Card style={styles.row}>
              <View style={styles.icon}>
                <Ionicons name={item.icon} size={20} color={colors.red} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.copy}>{item.copy}</Text>
              </View>
              {item.pro && !isPro ? <Text style={styles.badge}>Pro</Text> : null}
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Card>
          </Pressable>
        </Link>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tagline: { color: colors.muted, marginBottom: 4 },
  plan: { color: colors.muted, marginBottom: 8, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontWeight: '700', fontSize: 16 },
  copy: { color: colors.muted, marginTop: 2, fontSize: 12 },
  badge: { color: colors.red, fontWeight: '800', fontSize: 12 },
});
