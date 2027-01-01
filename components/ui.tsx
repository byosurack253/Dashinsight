import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, phoneMaxWidth, radius, spacing } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { formatRangeLabel, shiftRange } from '@/lib/dates';
import type { Period } from '@/lib/types';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const { width } = useWindowDimensions();
  const compact = width < 420;
  const scrollStyle = [styles.scroll, compact && styles.scrollCompact];
  const body = scroll ? (
    <ScrollView contentContainerStyle={scrollStyle} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={scrollStyle}>{children}</View>
  );
  return (
    <View style={styles.page}>
      <View style={styles.phone}>{body}</View>
    </View>
  );
}

export function Header({
  title,
  back,
  right,
}: {
  title: string;
  back?: boolean;
  right?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      {back ? (
        <Link href="/(tabs)/more" asChild>
          <Pressable style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
        </Link>
      ) : (
        <Link href="/(tabs)/more" asChild>
          <Pressable style={styles.iconBtn}>
            <Ionicons name="menu" size={22} color={colors.text} />
          </Pressable>
        </Link>
      )}
      <Text style={styles.headerTitle}>{title}</Text>
      <View style={styles.headerRight}>{right ?? <Ionicons name="notifications-outline" size={20} color={colors.text} />}</View>
    </View>
  );
}

export function DateRangeBar({ period }: { period?: Period }) {
  const { range, setRange, period: currentPeriod } = useApp();
  const activePeriod = period ?? currentPeriod;
  return (
    <View style={styles.rangeBar}>
      <Pressable onPress={() => setRange(shiftRange(range, -1, activePeriod))} style={styles.iconBtn}>
        <Ionicons name="chevron-back" size={18} color={colors.text} />
      </Pressable>
      <View style={styles.rangeCenter}>
        <Ionicons name="calendar-outline" size={16} color={colors.muted} />
        <Text style={styles.rangeText}>{formatRangeLabel(range)}</Text>
      </View>
      <Pressable onPress={() => setRange(shiftRange(range, 1, activePeriod))} style={styles.iconBtn}>
        <Ionicons name="chevron-forward" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
}

export function SampleBanner() {
  const { data, restoreSample, clearSample } = useApp();
  if (!data.sampleLoaded) return null;
  return (
    <View style={styles.banner}>
      <Text style={styles.bannerText}>
        Sample week loaded for May 13-19, 2024. Import screenshots to replace this data.
      </Text>
      <View style={styles.bannerActions}>
        <Pressable onPress={restoreSample}>
          <Text style={styles.bannerLink}>Restore sample</Text>
        </Pressable>
        <Pressable onPress={clearSample}>
          <Text style={styles.bannerLink}>Clear sample</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PeriodTabs({
  value,
  onChange,
}: {
  value: Period;
  onChange: (period: Period) => void;
}) {
  const items: Period[] = ['day', 'week', 'month', 'year'];
  return (
    <View style={styles.periodRow}>
      {items.map((item) => {
        const active = item === value;
        return (
          <Pressable key={item} onPress={() => onChange(item)} style={[styles.periodChip, active && styles.periodChipActive]}>
            <Text style={[styles.periodText, active && styles.periodTextActive]}>
              {item[0].toUpperCase() + item.slice(1)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.primaryBtn}>
      <Text style={styles.primaryBtnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
  },
  phone: {
    flex: 1,
    width: '100%',
    maxWidth: phoneMaxWidth,
    backgroundColor: colors.bg,
  },
  scroll: {
    padding: spacing.lg,
    paddingBottom: 32,
    gap: spacing.md,
  },
  scrollCompact: {
    padding: spacing.sm,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  headerRight: {
    width: 36,
    alignItems: 'flex-end',
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  rangeCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rangeText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  banner: {
    backgroundColor: colors.redSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 8,
  },
  bannerText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  bannerActions: {
    flexDirection: 'row',
    gap: 16,
  },
  bannerLink: {
    color: colors.red,
    fontWeight: '700',
    fontSize: 13,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  periodChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radius.sm,
  },
  periodChipActive: {
    backgroundColor: colors.red,
  },
  periodText: {
    color: colors.muted,
    fontWeight: '600',
  },
  periodTextActive: {
    color: colors.text,
  },
  primaryBtn: {
    backgroundColor: colors.red,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: colors.text,
    fontWeight: '800',
    fontSize: 16,
  },
});
