import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/constants/theme';
import type { HotspotSummary } from '@/lib/hotspots';

export function HotspotMap({ hotspots }: { hotspots: HotspotSummary[] }) {
  const placed = hotspots.filter((spot) => typeof spot.lat === 'number' && typeof spot.lon === 'number');
  if (!placed.length) {
    return (
      <View style={styles.map}>
        <Text style={styles.note}>The live map needs a rounded location on the shared reports. Area names still appear in the list.</Text>
      </View>
    );
  }

  const lats = placed.map((spot) => spot.lat as number);
  const lons = placed.map((spot) => spot.lon as number);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const latSpan = Math.max(0.02, maxLat - minLat);
  const lonSpan = Math.max(0.02, maxLon - minLon);
  const single = placed.length === 1;

  return (
    <View style={styles.wrap}>
      <Text style={styles.caption}>Live map · locations rounded to about 1 km · no driver identity</Text>
      <View style={styles.map}>
      {placed.map((spot) => {
        const top = single ? 50 : 18 + ((maxLat - (spot.lat as number)) / latSpan) * 64;
        const left = single ? 50 : 12 + (((spot.lon as number) - minLon) / lonSpan) * 76;
        const size = Math.min(54, 22 + spot.recentOrderCount * 6);
        return (
          <View
            key={spot.area}
            style={[
              styles.pin,
              {
                top: `${top}%`,
                left: `${left}%`,
                width: size,
                height: size,
                borderRadius: size / 2,
                marginLeft: -size / 2,
                marginTop: -size / 2,
              },
            ]}>
            <Text style={styles.pinCount}>{spot.recentOrderCount}</Text>
            <Text style={styles.pinLabel}>{spot.area}</Text>
          </View>
        );
      })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  map: {
    height: 240,
    borderRadius: 16,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'visible',
    marginBottom: 18,
  },
  caption: { color: colors.muted, fontSize: 12 },
  note: { color: colors.muted, lineHeight: 20 },
  pin: {
    position: 'absolute',
    backgroundColor: 'rgba(242, 27, 42, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinCount: { color: colors.text, fontWeight: '800', fontSize: 12 },
  pinLabel: { color: colors.text, fontSize: 10, fontWeight: '700', position: 'absolute', top: '100%', width: 80, textAlign: 'center' },
});
