import { dashDuplicateKey, dashAlreadyLoggedLabel } from './dashKey';
import { parseMoney } from './format';
import type { DashDraft } from './parseDash';
import type { AppData, Delivery } from './types';

function cents(text: string): number | null {
  const match = /^\$?(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, '') + (match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(value) ? value : null;
}

export function alreadyLogged(data: AppData, date: string, start: string, end: string, total: number) {
  const key = dashDuplicateKey(date, start, end, total);
  return data.sessions.some((row) => {
    if (row.dashKey === key) return true;
    const same = row.date === date && (row.total ?? 0).toFixed(2) === total.toFixed(2);
    return same && (!start || !end || !row.startTime || !row.endTime);
  }) || data.deliveries.some((row) => row.dashKey === key);
}

export function prepareBatch(data: AppData, drafts: DashDraft[]) {
  const next = { ...data, deliveries: [...data.deliveries], sessions: [...data.sessions], offers: [...data.offers] };
  const saved: number[] = [];
  const notes: string[] = [];
  const stamp = Date.now();
  for (const [index, draft] of drafts.entries()) {
    const { date, startTime, endTime } = draft;
    const amount = cents(draft.total);
    if (!date || !amount) {
      notes.push("Dash " + (index + 1) + " needs a date and a positive total.");
      continue;
    }
    const total = amount / 100;
    if (alreadyLogged(next, date, startTime, endTime, total)) {
      notes.push(dashAlreadyLoggedLabel(date, startTime, endTime, total));
      continue;
    }
    const merchants = draft.merchants.length ? draft.merchants : [
      { name: draft.reimbursement ? 'Reimbursement' : 'DoorDash dash', amount: draft.total },
    ];
    const single = merchants.length === 1;
    // A single delivery owns the corrected total. Never guess how to split a difference.
    const amounts = single ? [amount] : merchants.map((row) => cents(row.amount));
    if (amounts.includes(null) || amounts.reduce<number>((sum, n) => sum + (n ?? 0), 0) !== amount) {
      notes.push("Dash " + (index + 1) + " needs merchant amounts that add up to the total.");
      continue;
    }
    const dashKey = dashDuplicateKey(date, startTime, endTime, total);
    const suffix = stamp + '-' + index;
    const deliveries = merchants.map((merchant, i): Delivery => ({
      id: 'imp-' + suffix + '-' + i, merchant: merchant.name, date, startTime, endTime, dashKey,
      time: startTime || '12:00', total: amounts[i]! / 100,
      basePay: parseMoney((single && draft.basePay) || merchant.basePay || ''),
      tip: parseMoney((single && draft.tip) || merchant.tip || ''),
      status: 'completed', source: 'import',
      minutes: single ? Number(draft.activeMinutes) || undefined : undefined,
      notes: draft.deliveryCount ? draft.deliveryCount + ' deliveries on this dash' : undefined,
    }));
    next.deliveries.unshift(...deliveries);
    next.offers.unshift(...deliveries.map((row) => ({
      id: 'off-' + row.id, date, merchant: row.merchant, accepted: true, deliveryId: row.id,
    })));
    next.sessions.unshift({
      id: 'dash-' + suffix, date, startTime, endTime, total, dashKey,
      dashMinutes: Number(draft.dashMinutes) || 0, activeMinutes: Number(draft.activeMinutes) || 0,
      basePay: parseMoney(draft.basePay) || undefined, tip: parseMoney(draft.tip) || undefined,
    });
    saved.push(index);
  }
  return { next, saved, notes };
}
