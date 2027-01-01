import { parseMoney, round2 } from './format';
import type { AppData, OfferScan, OfferScore } from './types';

export function scoreOffer(scan: OfferScan, data: AppData): OfferScore {
  const pay = parseMoney(scan.pay);
  const miles = Number(scan.miles) || 0;
  const minutes = Number(scan.minutes) || 0;
  const perMile = miles > 0 ? round2(pay / miles) : 0;
  const perHour = minutes > 0 ? round2(pay / (minutes / 60)) : 0;

  const completed = data.deliveries.filter((item) => item.status === 'completed');
  const historyPay = completed.length
    ? round2(completed.reduce((sum, item) => sum + item.total, 0) / completed.length)
    : 0;
  const activeMinutes = data.sessions.reduce((sum, item) => sum + item.activeMinutes, 0);
  const historyEarnings = completed.reduce((sum, item) => sum + item.total, 0);
  const historyHourly = activeMinutes ? round2(historyEarnings / (activeMinutes / 60)) : 0;
  const merchantHistory = completed.filter(
    (item) => scan.merchant && item.merchant.toLowerCase() === scan.merchant.toLowerCase(),
  );
  const merchantAvg = merchantHistory.length
    ? round2(merchantHistory.reduce((sum, item) => sum + item.total, 0) / merchantHistory.length)
    : 0;

  const reasons: string[] = [];
  reasons.push(miles > 0 ? `${moneyLabel(perMile)} per mile` : 'Miles were not read from the offer.');
  reasons.push(minutes > 0 ? `${moneyLabel(perHour)} per hour from the estimated time` : 'Estimated time was not read from the offer.');
  if (historyPay) reasons.push(`Your stored average is ${moneyLabel(historyPay)} per delivery.`);
  if (historyHourly) reasons.push(`Your stored active pace is ${moneyLabel(historyHourly)} per hour.`);
  if (merchantAvg) reasons.push(`${scan.merchant} has averaged ${moneyLabel(merchantAvg)} in your history.`);
  reasons.push('Traffic was not included. No live traffic or maps API is available without a key.');

  let recommendation: OfferScore['recommendation'] = 'borderline';
  const hourlyFloor = Math.max(18, historyHourly ? historyHourly * 0.55 : 18);
  const payFloor = historyPay ? historyPay * 0.7 : 8;

  if (pay <= 0 || (miles > 0 && perMile < 1) || (minutes > 0 && perHour < 14) || (historyPay > 0 && pay < historyPay * 0.55)) {
    recommendation = 'skip';
  } else if (
    (miles === 0 || perMile >= 1.75) &&
    (minutes === 0 || perHour >= hourlyFloor) &&
    pay >= payFloor
  ) {
    recommendation = 'good';
  }

  return {
    recommendation,
    pay,
    miles,
    minutes,
    perMile,
    perHour,
    historyPay,
    historyHourly,
    merchantAvg,
    trafficIncluded: false,
    reasons,
  };
}

function moneyLabel(value: number): string {
  return `$${value.toFixed(2)}`;
}
