import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Header, SampleBanner, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';

const ITEMS = [
  { href: '/peak-times', title: 'Peak Times', copy: 'Find your best days and peak earning hours.', icon: 'time-outline' },
  { href: '/goals', title: 'Goals & Progress', copy: 'Track weekly goals and completed deliveries.', icon: 'flag-outline' },
  { href: '/tips', title: 'Tip Insights', copy: 'Analyze tips, tip rate, and high tippers.', icon: 'cash-outline' },
  { href: '/time', title: 'Time Optimization', copy: 'See dash time, active time, and hourly pace.', icon: 'speedometer-outline' },
  { href: '/reports', title: 'Reports & Exports', copy: 'Generate income reports for taxes and tracking.', icon: 'document-text-outline' },
  { href: '/scan-offer', title: 'Scan Offer', copy: 'Photograph a live offer on another phone and score the deal.', icon: 'camera-outline' },
  { href: '/import', title: 'Import Screenshots', copy: 'Pick screenshots and extract earnings with OCR.', icon: 'images-outline' },
  { href: '/live-capture', title: 'Live Screen Capture', copy: 'Android: start a share and OCR the screen. iPhone uses import.', icon: 'phone-portrait-outline' },
] as const;

export default function MoreScreen() {
  return (
    <Screen>
      <Header title="More" />
      <SampleBanner />
      <Text style={styles.tagline}>Know Your Dash. Maximize Every Mile.</Text>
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
});
