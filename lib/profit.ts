import { completedInRange, statsForRange } from './analytics';
import { endOfWeek, startOfWeek } from './dates';
import { round2 } from './format';
import type { AppData, DateRange } from './types';

export const DEFAULT_COST_PER_MILE = 0.67;

export interface WeeklyProfit {
  week: DateRange;
  earnings: number;
  miles: number;
  mileageCost: number;
  kept: number;
  activeMinutes: number;
  keptPerHour: number;
  costPerMile: number;
  milesRecorded: boolean;
  timeRecorded: boolean;
  deliveries: number;
}

export function costPerMile(data: AppData): number {
  const value = data.goals.costPerMile;
  return typeof value === 'number' && value >= 0 ? value : DEFAULT_COST_PER_MILE;
}

export function weeklyProfit(data: AppData, anchor: string): WeeklyProfit {
  const week = { start: startOfWeek(anchor), end: endOfWeek(anchor) };
  const rows = completedInRange(data, week);
  const stats = statsForRange(data, week);
  const miles = round2(rows.reduce((sum, row) => sum + (row.miles || 0), 0));
  const orderMinutes = rows.reduce((sum, row) => sum + (row.minutes || 0), 0);
  const activeMinutes = stats.activeMinutes || orderMinutes;
  const rate = costPerMile(data);
  const mileageCost = round2(miles * rate);
  const kept = round2(stats.totalEarnings - mileageCost);
  return {
    week,
    earnings: stats.totalEarnings,
    miles,
    mileageCost,
    kept,
    activeMinutes,
    keptPerHour: activeMinutes > 0 ? round2(kept / (activeMinutes / 60)) : 0,
    costPerMile: rate,
    milesRecorded: rows.some((row) => (row.miles || 0) > 0),
    timeRecorded: activeMinutes > 0,
    deliveries: rows.length,
  };
}

export function weeklyRecapText(profit: WeeklyProfit): string {
  const lines = [
    `DashInsight weekly recap ${profit.week.start} to ${profit.week.end}`,
    `Earnings ${profit.earnings.toFixed(2)}`,
    `Miles ${profit.milesRecorded ? profit.miles.toFixed(1) : 'not recorded'}`,
    `Mileage cost ${profit.mileageCost.toFixed(2)} at $${profit.costPerMile.toFixed(2)} per mile`,
    `Kept after miles ${profit.kept.toFixed(2)}`,
    `Time ${profit.timeRecorded ? `${Math.round(profit.activeMinutes)} min` : 'not recorded'}`,
    profit.timeRecorded ? `Kept per hour ${profit.keptPerHour.toFixed(2)}` : 'Kept per hour needs recorded time',
    `Deliveries ${profit.deliveries}`,
    'This recap is from one driver\'s own DashInsight data. It is not an order and DashInsight does not accept offers.',
  ];
  return lines.join('\n');
}
