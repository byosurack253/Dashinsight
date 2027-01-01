import { dashAlreadyLoggedLabel, dashDuplicateKey } from './dashKey';
import { parseMoney, round2 } from './format';
import type { DashDraft } from './parseDash';
import type { AppData, DashSession, Delivery } from './types';

export interface ImportBatchResult {
  next: AppData;
  saved: number;
  savedIndexes: number[];
  duplicates: number;
  skipped: number;
  ambiguous: number;
  notes: string[];
}

export function exactCents(text: string): number | null {
  const match = /^\$?(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, '') + (match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(value) ? value : null;
}

function dashLogged(data: AppData, date: string, startTime: string, endTime: string, total: number): boolean {
  const key = dashDuplicateKey(date, startTime, endTime, total);
  return (
    data.sessions.some((session) => {
      if (session.dashKey === key) return true;
      const sameDayTotal = session.date === date && (session.total ?? 0).toFixed(2) === total.toFixed(2);
      const missingTime = !startTime || !endTime || !session.startTime || !session.endTime;
      return sameDayTotal && missingTime;
    }) || data.deliveries.some((delivery) => delivery.dashKey === key)
  );
}

export function reduceImportBatch(latest: AppData, drafts: DashDraft[]): ImportBatchResult {
  const notes: string[] = [];
  const savedIndexes: number[] = [];
  let saved = 0;
  let duplicates = 0;
  let skipped = 0;
  let ambiguous = 0;
  let next: AppData = {
    ...latest,
    deliveries: [...latest.deliveries],
    sessions: [...latest.sessions],
    offers: [...latest.offers],
    sampleLoaded: false,
  };

  drafts.forEach((draft, index) => {
    const amount = exactCents(draft.total);
    if (!draft.date || amount === null || amount <= 0) {
      skipped += 1;
      notes.push(`Dash ${index + 1} needs a date and a positive total.`);
      return;
    }
    const total = amount / 100;
    if (!draft.startTime || !draft.endTime) {
      ambiguous += 1;
      notes.push(`Dash ${index + 1} has an ambiguous time and was flagged.`);
    }
    if (dashLogged(next, draft.date, draft.startTime, draft.endTime, total)) {
      duplicates += 1;
      notes.push(dashAlreadyLoggedLabel(draft.date, draft.startTime, draft.endTime, total));
      return;
    }

    const key = dashDuplicateKey(draft.date, draft.startTime, draft.endTime, total);
    const merchants = draft.merchants.length
      ? draft.merchants
      : [{ name: draft.reimbursement ? 'Reimbursement' : 'DoorDash dash', amount: draft.total }];
    const single = merchants.length === 1;
    // A single delivery owns the corrected total. Never guess how to split a difference.
    const amounts = single ? [amount] : merchants.map((merchant) => exactCents(merchant.amount));
    if (amounts.includes(null) || amounts.reduce<number>((sum, n) => sum + (n ?? 0), 0) !== amount) {
      skipped += 1;
      notes.push(`Dash ${index + 1} needs merchant amounts that add up to the total.`);
      return;
    }

    const deliveries: Delivery[] = merchants.map((merchant, merchantIndex) => ({
      id: `imp-${key}-${merchantIndex}`,
      merchant: merchant.name,
      date: draft.date,
      time: draft.startTime || '12:00',
      basePay: parseMoney((single && draft.basePay) || merchant.basePay || ''),
      tip: parseMoney((single && draft.tip) || merchant.tip || ''),
      total: round2(amounts[merchantIndex]! / 100),
      status: 'completed' as const,
      source: 'import' as const,
      minutes: Number(draft.activeMinutes) || undefined,
      notes: draft.deliveryCount ? `${draft.deliveryCount} deliveries on this dash` : undefined,
      startTime: draft.startTime,
      endTime: draft.endTime,
      dashKey: key,
    }));

    const session: DashSession = {
      id: `dash-${key}`,
      date: draft.date,
      dashMinutes: Number(draft.dashMinutes) || 0,
      activeMinutes: Number(draft.activeMinutes) || 0,
      startTime: draft.startTime,
      endTime: draft.endTime,
      total,
      basePay: parseMoney(draft.basePay) || undefined,
      tip: parseMoney(draft.tip) || undefined,
      dashKey: key,
    };

    next = {
      ...next,
      deliveries: [...deliveries, ...next.deliveries],
      sessions: [session, ...next.sessions],
    };
    saved += 1;
    savedIndexes.push(index);
  });

  return { next, saved, savedIndexes, duplicates, skipped, ambiguous, notes };
}
