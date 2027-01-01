import type { AppData } from './types';

type Check = (x: unknown) => boolean;
const object = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const str: Check = (x) => typeof x === 'string';
const id: Check = (x) => typeof x === 'string' && x.trim().length > 0;
const num: Check = (x) => typeof x === 'number' && Number.isFinite(x);
const positiveOrZero: Check = (x) => num(x) && Number(x) >= 0;
const bool: Check = (x) => typeof x === 'boolean';
const list = (check: Check): Check => (x) => Array.isArray(x) && x.every(check);
const oneOf = (...values: string[]): Check => (x) => typeof x === 'string' && values.includes(x);

function shape(required: Record<string, Check>, optional: Record<string, Check> = {}): Check {
  const fields = { ...required, ...optional };
  return (x) =>
    object(x) &&
    Object.keys(required).every((k) => Object.hasOwn(x, k)) &&
    Object.keys(x).every((k) => Object.hasOwn(fields, k) && fields[k]!(x[k]));
}

const times = { startTime: str, endTime: str, dashKey: str };
const delivery = shape(
  {
    id,
    merchant: str,
    date: str,
    time: str,
    basePay: num,
    tip: num,
    total: num,
    status: oneOf('completed', 'cancelled'),
    source: oneOf('sample', 'import', 'manual', 'capture'),
  },
  { ...times, notes: str, area: str, miles: positiveOrZero, minutes: positiveOrZero },
);
const session = shape(
  { id, date: str, dashMinutes: positiveOrZero, activeMinutes: positiveOrZero },
  { ...times, total: num, basePay: num, tip: num, possibleDuplicate: bool },
);
const offer = shape({ id, date: str, merchant: str, accepted: bool }, { deliveryId: str });
const goals = shape(
  { weeklyEarnings: num, weeklyDeliveries: num, dailyEarnings: num },
  { costPerMile: positiveOrZero },
);
export const appDataSchema = shape({
  deliveries: list(delivery),
  sessions: list(session),
  offers: list(offer),
  goals,
  sampleLoaded: bool,
});

export type Read =
  | { status: 'missing' }
  | { status: 'unavailable'; error: unknown }
  | { status: 'corrupt'; raw: string; error: 'syntax' | 'shape' }
  | { status: 'legacy' | 'sample' | 'unsupported'; raw: string }
  | { status: 'conflict'; raw: string }
  | { status: 'ok'; data: AppData; raw: string };

export function parseAndValidate(raw: string | null): Exclude<Read, { status: 'unavailable' | 'conflict' }> {
  if (raw === null) return { status: 'missing' };
  let x: unknown;
  try {
    x = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', raw, error: 'syntax' };
  }
  if (!object(x) || !Object.hasOwn(x, 'schemaVersion')) return { status: 'legacy', raw };
  if (x.schemaVersion !== 1) return { status: 'unsupported', raw };
  if (Object.keys(x).length !== 2 || !Object.hasOwn(x, 'payload') || !appDataSchema(x.payload)) {
    return { status: 'corrupt', raw, error: 'shape' };
  }
  const data = x.payload as AppData;
  if (data.sampleLoaded || data.deliveries.some((d) => d.source === 'sample')) return { status: 'sample', raw };
  return { status: 'ok', data, raw };
}

export function encodeEnvelope(data: AppData): string {
  return JSON.stringify({ schemaVersion: 1, payload: data });
}

export function previewLegacy(raw: string): { ok: true; data: AppData } | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'syntax' };
  }
  if (!appDataSchema(parsed)) return { ok: false, reason: 'shape' };
  const data = parsed as AppData;
  if (data.sampleLoaded || data.deliveries.some((d) => d.source === 'sample')) {
    return { ok: false, reason: 'sample' };
  }
  return { ok: true, data };
}

export function isAppData(value: unknown): value is AppData {
  return appDataSchema(value);
}
