import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors } from '@/constants/theme';

export function LineChart({
  values,
  labels,
}: {
  values: number[];
  labels: string[];
}) {
  const width = 320;
  const height = 150;
  const pad = 16;
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => {
    const x = pad + (index * (width - pad * 2)) / Math.max(values.length - 1, 1);
    const y = height - pad - (value / max) * (height - pad * 2);
    return { x, y };
  });
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${points[points.length - 1]?.x ?? pad} ${height - pad} L ${points[0]?.x ?? pad} ${height - pad} Z`;

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="earnFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.red} stopOpacity="0.35" />
            <Stop offset="1" stopColor={colors.red} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d={area} fill="url(#earnFill)" />
        <Path d={line} stroke={colors.red} strokeWidth={3} fill="none" />
        {points.map((point, index) => (
          <Circle key={labels[index] ?? index} cx={point.x} cy={point.y} r={4} fill={colors.red} />
        ))}
      </Svg>
      <View style={styles.labels}>
        {labels.map((label) => (
          <Text key={label} style={styles.label}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function BarChart({
  values,
  labels,
}: {
  values: number[];
  labels: string[];
}) {
  const width = 320;
  const height = 160;
  const max = Math.max(...values, 1);
  const gap = 10;
  const barWidth = (width - gap * (values.length + 1)) / Math.max(values.length, 1);

  return (
    <View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {values.map((value, index) => {
          const barHeight = (value / max) * (height - 16);
          const x = gap + index * (barWidth + gap);
          const y = height - barHeight;
          return <Rect key={labels[index] ?? index} x={x} y={y} width={barWidth} height={barHeight} rx={4} fill={colors.red} />;
        })}
      </Svg>
      <View style={styles.labels}>
        {labels.map((label) => (
          <Text key={label} style={styles.label}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function Heatmap({
  days,
  hours,
  grid,
}: {
  days: string[];
  hours: number[];
  grid: { earnings: number; count: number }[][];
}) {
  const max = Math.max(...grid.flat().map((cell) => cell.earnings), 1);
  return (
    <View style={{ gap: 6 }}>
      {grid.map((row, dayIndex) => (
        <View key={days[dayIndex]} style={styles.heatRow}>
          <Text style={styles.heatDay}>{days[dayIndex]}</Text>
          {row.map((cell, hourIndex) => {
            const intensity = cell.earnings / max;
            const backgroundColor =
              intensity > 0.66 ? colors.heatmapHigh : intensity > 0.33 ? colors.heatmapMid : intensity > 0 ? colors.heatmapLow : '#241416';
            return <View key={`${days[dayIndex]}-${hours[hourIndex]}`} style={[styles.heatCell, { backgroundColor }]} />;
          })}
        </View>
      ))}
      <View style={styles.heatHours}>
        <Text style={styles.heatDay} />
        <Text style={styles.heatHourLabel}>10 AM</Text>
        <Text style={styles.heatHourLabel}>2 PM</Text>
        <Text style={styles.heatHourLabel}>6 PM</Text>
        <Text style={styles.heatHourLabel}>10 PM</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  label: {
    color: colors.muted,
    fontSize: 11,
    flex: 1,
    textAlign: 'center',
  },
  heatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heatDay: {
    width: 32,
    color: colors.muted,
    fontSize: 11,
  },
  heatCell: {
    flex: 1,
    height: 16,
    borderRadius: 3,
  },
  heatHours: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 32,
  },
  heatHourLabel: {
    color: colors.muted2,
    fontSize: 10,
  },
});
