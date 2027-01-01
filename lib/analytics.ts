import { inRange, previousRange } from './dates';
import { round2 } from './format';
import type { AppData, DateRange, Delivery, MerchantSort, RangeStats } from './types';

export function completedInRange(data: AppData, range: DateRange): Delivery[] {
  return data.deliveries.filter((item) => item.status === 'completed' && inRange(item.date, range));
}

export interface DashDelta {
  dashKey: string;
  date: string;
  acceptedTotal: number;
  deliveryTotal: number;
  delta: number;
}

export function dashDeltas(data: AppData, range?: DateRange): DashDelta[] {
  const deliveries = data.deliveries.filter((item) => item.status === 'completed' && (!range || inRange(item.date, range)));
  const deltas: DashDelta[] = [];
  for (const session of data.sessions) {
    if (!session.dashKey || session.total === undefined) continue;
    if (range && !inRange(session.date, range)) continue;
    const rows = deliveries.filter((item) => item.dashKey === session.dashKey);
    if (!rows.length) continue;
    const deliveryTotal = round2(rows.reduce((sum, item) => sum + item.total, 0));
    const acceptedTotal = round2(session.total);
    const delta = round2(acceptedTotal - deliveryTotal);
    if (delta !== 0) {
      deltas.push({ dashKey: session.dashKey, date: session.date, acceptedTotal, deliveryTotal, delta });
    }
  }
  return deltas;
}

export function acceptedEarnings(data: AppData, range: DateRange): number {
  const deliveries = completedInRange(data, range);
  const sessions = data.sessions.filter((item) => inRange(item.date, range));
  const counted = new Set<string>();
  let total = 0;
  for (const session of sessions) {
    if (!session.dashKey || session.total === undefined) continue;
    const rows = deliveries.filter((item) => item.dashKey === session.dashKey);
    if (!rows.length) continue;
    total += session.total;
    counted.add(session.dashKey);
  }
  for (const delivery of deliveries) {
    if (delivery.dashKey && counted.has(delivery.dashKey)) continue;
    total += delivery.total;
  }
  return round2(total);
}

export function statsForRange(data: AppData, range: DateRange): RangeStats {
  const deliveries = completedInRange(data, range);
  const cancelled = data.deliveries.filter((item) => item.status === 'cancelled' && inRange(item.date, range)).length;
  const offers = data.offers.filter((item) => inRange(item.date, range));
  const accepted = offers.filter((item) => item.accepted).length;
  const sessions = data.sessions.filter((item) => inRange(item.date, range));
  const totalEarnings = acceptedEarnings(data, range);
  let basePay = deliveries.reduce((sum, item) => sum + item.basePay, 0);
  let tips = deliveries.reduce((sum, item) => sum + item.tip, 0);
  for (const session of sessions) {
    if (!session.dashKey) continue;
    const rows = deliveries.filter((item) => item.dashKey === session.dashKey);
    if (!rows.length) continue;
    if (session.basePay && rows.every((item) => !item.basePay)) basePay += session.basePay;
    if (session.tip && rows.every((item) => !item.tip)) tips += session.tip;
  }
  basePay = round2(basePay);
  tips = round2(tips);
  const dashMinutes = sessions.reduce((sum, item) => sum + item.dashMinutes, 0);
  const activeMinutes = sessions.reduce((sum, item) => sum + item.activeMinutes, 0);
  const previous = previousRange(range);
  const previousEarnings = acceptedEarnings(data, previous);
  const earningsChangePct = previousEarnings === 0 ? 0 : ((totalEarnings - previousEarnings) / previousEarnings) * 100;

  return {
    totalEarnings,
    basePay,
    tips,
    deliveries: deliveries.length,
    offers: offers.length,
    accepted,
    cancelled,
    acceptanceRate: offers.length ? (accepted / offers.length) * 100 : 0,
    completionRate: accepted ? (deliveries.length / accepted) * 100 : 0,
    dashMinutes,
    activeMinutes,
    previousEarnings,
    earningsChangePct,
  };
}

export function earningsByDate(data: AppData, range: DateRange): { date: string; total: number }[] {
  const map = new Map<string, number>();
  const deliveries = completedInRange(data, range);
  const counted = new Set<string>();
  for (const session of data.sessions.filter((item) => inRange(item.date, range))) {
    if (!session.dashKey || session.total === undefined) continue;
    const rows = deliveries.filter((item) => item.dashKey === session.dashKey);
    if (!rows.length) continue;
    map.set(session.date, round2((map.get(session.date) ?? 0) + session.total));
    counted.add(session.dashKey);
  }
  for (const delivery of deliveries) {
    if (delivery.dashKey && counted.has(delivery.dashKey)) continue;
    map.set(delivery.date, round2((map.get(delivery.date) ?? 0) + delivery.total));
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, total]) => ({ date, total }));
}

export function merchantRows(data: AppData, range: DateRange, sort: MerchantSort) {
  const map = new Map<string, { merchant: string; earnings: number; deliveries: number; tips: number }>();
  for (const delivery of completedInRange(data, range)) {
    const current = map.get(delivery.merchant) ?? {
      merchant: delivery.merchant,
      earnings: 0,
      deliveries: 0,
      tips: 0,
    };
    current.earnings = round2(current.earnings + delivery.total);
    current.tips = round2(current.tips + delivery.tip);
    current.deliveries += 1;
    map.set(delivery.merchant, current);
  }
  const rows = [...map.values()].map((row) => ({
    ...row,
    avg: row.deliveries ? round2(row.earnings / row.deliveries) : 0,
    avgTip: row.deliveries ? round2(row.tips / row.deliveries) : 0,
  }));
  rows.sort((a, b) => {
    if (sort === 'deliveries') return b.deliveries - a.deliveries || b.earnings - a.earnings;
    if (sort === 'tip') return b.avgTip - a.avgTip || b.tips - a.tips;
    return b.earnings - a.earnings;
  });
  return rows;
}

export function hourlyHeatmap(data: AppData, range: DateRange) {
  const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const grid = days.map(() => hours.map(() => ({ earnings: 0, count: 0 })));
  for (const delivery of completedInRange(data, range)) {
    const date = new Date(`${delivery.date}T12:00:00`);
    const dayIndex = (date.getDay() + 6) % 7;
    const hour = Number(delivery.time.slice(0, 2));
    const hourIndex = hours.indexOf(hour);
    if (hourIndex >= 0) {
      grid[dayIndex][hourIndex].earnings += delivery.total;
      grid[dayIndex][hourIndex].count += 1;
    }
  }
  return { hours, days, grid };
}

export function bestTimeWindows(data: AppData, range: DateRange) {
  const windows = [
    { label: '11:00 AM - 1:00 PM', start: 11, end: 13 },
    { label: '4:00 PM - 6:00 PM', start: 16, end: 18 },
    { label: '8:00 PM - 10:00 PM', start: 20, end: 22 },
    { label: '12:00 PM - 2:00 PM', start: 12, end: 14 },
    { label: '5:00 PM - 7:00 PM', start: 17, end: 19 },
  ];
  const deliveries = completedInRange(data, range);
  const scored = windows.map((window) => {
    const matched = deliveries.filter((item) => {
      const hour = Number(item.time.slice(0, 2));
      return hour >= window.start && hour < window.end;
    });
    const earnings = matched.reduce((sum, item) => sum + item.total, 0);
    const hours = Math.max(1, window.end - window.start);
    return {
      label: window.label,
      perHour: round2(earnings / hours / Math.max(1, uniqueDays(matched))),
      earnings: round2(earnings),
      deliveries: matched.length,
    };
  });
  return scored.sort((a, b) => b.perHour - a.perHour).slice(0, 3);
}

function uniqueDays(deliveries: Delivery[]): number {
  return new Set(deliveries.map((item) => item.date)).size;
}

export function tipInsights(data: AppData, range: DateRange) {
  const deliveries = completedInRange(data, range);
  const tips = deliveries.map((item) => item.tip);
  const totalTips = round2(tips.reduce((sum, value) => sum + value, 0));
  const avgTip = deliveries.length ? round2(totalTips / deliveries.length) : 0;
  const tipShare = deliveries.length
    ? (totalTips / Math.max(0.01, deliveries.reduce((sum, item) => sum + item.total, 0))) * 100
    : 0;
  const highTippers = merchantRows(data, range, 'tip').slice(0, 5);
  const buckets = [
    { label: '$0-$3', min: 0, max: 3, count: 0 },
    { label: '$3-$6', min: 3, max: 6, count: 0 },
    { label: '$6-$9', min: 6, max: 9, count: 0 },
    { label: '$9+', min: 9, max: Infinity, count: 0 },
  ];
  for (const tip of tips) {
    const bucket = buckets.find((item) => tip >= item.min && tip < item.max);
    if (bucket) bucket.count += 1;
  }
  return { totalTips, avgTip, tipShare, highTippers, buckets, deliveries: deliveries.length };
}
