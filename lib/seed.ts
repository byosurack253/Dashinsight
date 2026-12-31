import { round2 } from './format';
import type { AppData, DashSession, Delivery, Offer } from './types';

const WEEK = ['2024-05-13', '2024-05-14', '2024-05-15', '2024-05-16', '2024-05-17', '2024-05-18', '2024-05-19'];
const PREV = ['2024-05-06', '2024-05-07', '2024-05-08', '2024-05-09', '2024-05-10', '2024-05-11', '2024-05-12'];

type MerchantPlan = { name: string; count: number; total: number };

const FEATURED: Array<Omit<Delivery, 'id' | 'source' | 'status' | 'total'> & { total?: number }> = [
  { merchant: "McDonald's", date: '2024-05-19', time: '19:42', basePay: 12.75, tip: 11.0 },
  { merchant: 'Chipotle Mexican Grill', date: '2024-05-19', time: '19:15', basePay: 7.0, tip: 8.5 },
  { merchant: 'Walmart', date: '2024-05-19', time: '18:45', basePay: 6.25, tip: 3.5 },
  { merchant: 'Panda Express', date: '2024-05-19', time: '18:12', basePay: 7.0, tip: 6.25 },
  { merchant: 'Taco Bell', date: '2024-05-19', time: '17:45', basePay: 5.25, tip: 3.25 },
];

const MERCHANTS: MerchantPlan[] = [
  { name: 'Chipotle', count: 12, total: 156.25 },
  { name: 'Chipotle Mexican Grill', count: 9, total: 128.75 },
  { name: 'Walmart', count: 8, total: 112.5 },
  { name: 'Panera Bread', count: 7, total: 96.25 },
  { name: "McDonald's", count: 7, total: 87.75 },
  { name: 'Starbucks', count: 6, total: 64.5 },
  { name: 'Chick-fil-A', count: 4, total: 51.5 },
  { name: 'Panda Express', count: 3, total: 48.9 },
  { name: 'Taco Bell', count: 3, total: 48.86 },
  { name: "Wendy's", count: 3, total: 48.82 },
  { name: 'Subway', count: 3, total: 48.78 },
  { name: 'Target', count: 3, total: 48.74 },
  { name: "Domino's", count: 3, total: 48.7 },
  { name: 'Dunkin', count: 3, total: 48.66 },
  { name: 'Burger King', count: 3, total: 48.62 },
  { name: 'KFC', count: 3, total: 48.58 },
  { name: 'Popeyes', count: 3, total: 48.54 },
  { name: 'Little Caesars', count: 3, total: 49.86 },
];

function id(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

function splitAmount(total: number, count: number, reserved: number[]): number[] {
  const remainingCount = count - reserved.length;
  const remainingTotal = round2(total - reserved.reduce((sum, value) => sum + value, 0));
  if (remainingCount <= 0) return reserved;
  const amounts = [...reserved];
  let leftover = remainingTotal;
  for (let i = 0; i < remainingCount; i += 1) {
    const slotsLeft = remainingCount - i;
    const value = i === remainingCount - 1 ? leftover : round2(leftover / slotsLeft);
    amounts.push(value);
    leftover = round2(leftover - value);
  }
  return amounts;
}

function splitPay(total: number, preferTipShare = 0.584): { basePay: number; tip: number } {
  const tip = round2(total * preferTipShare);
  return { basePay: round2(total - tip), tip };
}

function timesForIndex(index: number): string {
  const slots = ['11:12', '11:48', '12:20', '12:55', '16:10', '16:42', '17:18', '18:05', '19:22', '20:14', '20:48', '21:16'];
  return slots[index % slots.length];
}

export function buildSampleData(): AppData {
  const merchantSum = round2(MERCHANTS.reduce((sum, item) => sum + item.total, 0));
  const merchantCount = MERCHANTS.reduce((sum, item) => sum + item.count, 0);
  if (merchantCount !== 86) {
    throw new Error(`Sample merchant count is ${merchantCount}, expected 86`);
  }
  if (merchantSum !== 1234.56) {
    throw new Error(`Sample merchant total is ${merchantSum}, expected 1234.56`);
  }

  const deliveries: Delivery[] = [];
  let deliveryN = 1;
  const featuredByMerchant = new Map<string, typeof FEATURED>();
  for (const item of FEATURED) {
    const list = featuredByMerchant.get(item.merchant) ?? [];
    list.push(item);
    featuredByMerchant.set(item.merchant, list);
  }

  let cursor = 0;
  for (const plan of MERCHANTS) {
    const featured = featuredByMerchant.get(plan.name) ?? [];
    const reserved = featured.map((item) => round2(item.basePay + item.tip));
    const amounts = splitAmount(plan.total, plan.count, reserved);
    featured.forEach((item, index) => {
      deliveries.push({
        id: id('del', deliveryN++),
        merchant: item.merchant,
        date: item.date,
        time: item.time,
        basePay: item.basePay,
        tip: item.tip,
        total: round2(item.basePay + item.tip),
        status: 'completed',
        source: 'sample',
      });
      amounts.shift();
      void index;
    });
    amounts.forEach((total, index) => {
      const date = WEEK[cursor % WEEK.length];
      cursor += 1;
      const pay = splitPay(total);
      deliveries.push({
        id: id('del', deliveryN++),
        merchant: plan.name,
        date: date === '2024-05-19' && featured.length ? WEEK[(cursor + 2) % 6] : date,
        time: timesForIndex(index + plan.count),
        basePay: pay.basePay,
        tip: pay.tip,
        total,
        status: 'completed',
        source: 'sample',
      });
    });
  }

  const weekDeliveries = deliveries.filter((item) => item.date >= '2024-05-13');
  const weekTotal = round2(weekDeliveries.reduce((sum, item) => sum + item.total, 0));
  const weekTips = round2(weekDeliveries.reduce((sum, item) => sum + item.tip, 0));
  const weekBase = round2(weekDeliveries.reduce((sum, item) => sum + item.basePay, 0));
  const tipDelta = round2(721.81 - weekTips);
  const baseDelta = round2(512.75 - weekBase);
  const adjustable = weekDeliveries.find((item) => item.merchant === 'KFC');
  if (adjustable) {
    adjustable.tip = round2(adjustable.tip + tipDelta);
    adjustable.basePay = round2(adjustable.basePay + baseDelta);
    adjustable.total = round2(adjustable.basePay + adjustable.tip);
  }
  const repairedTotal = round2(weekDeliveries.reduce((sum, item) => sum + item.total, 0));
  if (repairedTotal !== 1234.56 || weekTotal === 0) {
    const last = weekDeliveries[weekDeliveries.length - 1];
    last.total = round2(last.total + (1234.56 - repairedTotal));
    last.basePay = round2(last.total - last.tip);
  }

  const prevTarget = 1040.94;
  const prevMerchants = ['Chipotle', 'Walmart', "McDonald's", 'Starbucks', 'Panera Bread', 'Target', 'Subway'];
  let prevN = 1;
  let prevRunning = 0;
  for (let i = 0; i < 70; i += 1) {
    const date = PREV[i % PREV.length];
    const remaining = 70 - i;
    const leftover = round2(prevTarget - prevRunning);
    const total = i === 69 ? leftover : round2(leftover / remaining);
    const pay = splitPay(total, 0.55);
    deliveries.push({
      id: id('prev', prevN++),
      merchant: prevMerchants[i % prevMerchants.length],
      date,
      time: timesForIndex(i),
      basePay: pay.basePay,
      tip: pay.tip,
      total,
      status: 'completed',
      source: 'sample',
    });
    prevRunning = round2(prevRunning + total);
  }

  const offers: Offer[] = [];
  let offerN = 1;
  for (const delivery of deliveries.filter((item) => item.status === 'completed')) {
    offers.push({
      id: id('off', offerN++),
      date: delivery.date,
      merchant: delivery.merchant,
      accepted: true,
      deliveryId: delivery.id,
    });
  }
  const declinedMerchants = ['CVS', '7-Eleven', 'Pizza Hut', 'Popeyes', 'Little Caesars', 'Jack in the Box'];
  for (let i = 0; i < 16; i += 1) {
    offers.push({
      id: id('off', offerN++),
      date: WEEK[i % WEEK.length],
      merchant: declinedMerchants[i % declinedMerchants.length],
      accepted: false,
    });
  }

  const dashByDay = [380, 355, 340, 372, 348, 365, 392];
  const activeByDay = [250, 230, 228, 246, 232, 241, 268];
  const sessions: DashSession[] = WEEK.map((date, index) => ({
    id: id('ses', index + 1),
    date,
    dashMinutes: dashByDay[index],
    activeMinutes: activeByDay[index],
  }));
  PREV.forEach((date, index) => {
    sessions.push({
      id: id('prevses', index + 1),
      date,
      dashMinutes: 300 + index * 8,
      activeMinutes: 190 + index * 6,
    });
  });

  return {
    deliveries,
    offers,
    sessions,
    goals: {
      weeklyEarnings: 1200,
      weeklyDeliveries: 90,
      dailyEarnings: 160,
    },
    sampleLoaded: true,
  };
}

export function emptyData(): AppData {
  return {
    deliveries: [],
    offers: [],
    sessions: [],
    goals: {
      weeklyEarnings: 1200,
      weeklyDeliveries: 90,
      dailyEarnings: 160,
    },
    sampleLoaded: false,
  };
}
