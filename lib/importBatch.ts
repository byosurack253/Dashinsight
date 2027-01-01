import { dashAlreadyLoggedLabel, dashDuplicateKey } from './dashKey';
import { parseMoney, round2 } from './format';
import type { DashDraft } from './parseDash';
import type { AppData, DashSession, Delivery } from './types';

export interface ImportBatchResult {
  next: AppData;
  saved: number;
  duplicates: number;
  skipped: number;
  ambiguous: number;
  notes: string[];
}

function cents(value: number): number {
  return Math.round(value * 100);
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
    const total = parseMoney(draft.total);
    if (!draft.date || !total) {
      skipped += 1;
      notes.push(`Dash ${index + 1} needs a date and total before it can be logged.`);
      return;
    }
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
    let deliveries: Delivery[] = [];
    if (draft.merchants.length) {
      const missingAmount = draft.merchants.some((merchant) => !merchant.amount || !parseMoney(merchant.amount));
      if (missingAmount) {
        skipped += 1;
        notes.push(`Dash ${index + 1} is missing a merchant amount. The dash total was not substituted.`);
        return;
      }
      const merchantCents = draft.merchants.reduce((sum, merchant) => sum + cents(parseMoney(merchant.amount)), 0);
      if (merchantCents !== cents(total)) {
        skipped += 1;
        notes.push(
          `Dash ${index + 1} merchant amounts (${(merchantCents / 100).toFixed(2)}) do not reconcile to $${total.toFixed(2)}.`,
        );
        return;
      }
      deliveries = draft.merchants.map((merchant, merchantIndex) => ({
        id: `imp-${key}-${merchantIndex}`,
        merchant: merchant.name,
        date: draft.date,
        time: draft.startTime || '12:00',
        basePay: merchant.basePay ? parseMoney(merchant.basePay) : 0,
        tip: merchant.tip ? parseMoney(merchant.tip) : 0,
        total: round2(parseMoney(merchant.amount)),
        status: 'completed' as const,
        source: 'import' as const,
        minutes: Number(draft.activeMinutes) || undefined,
        notes: draft.deliveryCount ? `${draft.deliveryCount} deliveries on this dash` : undefined,
        startTime: draft.startTime,
        endTime: draft.endTime,
        dashKey: key,
      }));
    } else {
      deliveries = [
        {
          id: `imp-${key}-0`,
          merchant: draft.reimbursement ? 'Reimbursement' : 'DoorDash dash',
          date: draft.date,
          time: draft.startTime || '12:00',
          basePay: parseMoney(draft.basePay),
          tip: parseMoney(draft.tip),
          total: round2(total),
          status: 'completed',
          source: 'import',
          minutes: Number(draft.activeMinutes) || undefined,
          notes: draft.deliveryCount ? `${draft.deliveryCount} deliveries on this dash` : undefined,
          startTime: draft.startTime,
          endTime: draft.endTime,
          dashKey: key,
        },
      ];
    }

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
  });

  return { next, saved, duplicates, skipped, ambiguous, notes };
}
