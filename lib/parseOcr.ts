import { parseMoney, round2 } from './format';
import type { ExtractedFields } from './types';

const MERCHANTS = [
  'Chipotle Mexican Grill',
  'Chipotle',
  'Walmart',
  'Panera Bread',
  "McDonald's",
  'McDonalds',
  'Starbucks',
  'Chick-fil-A',
  'Panda Express',
  'Taco Bell',
  "Wendy's",
  'Subway',
  'Target',
  "Domino's",
  'Dunkin',
  'Burger King',
  'KFC',
  'Popeyes',
];

function firstMatch(text: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return '';
}

function moneyAfter(text: string, labels: string[]): string {
  for (const label of labels) {
    const pattern = new RegExp(`${label}[^$0-9]{0,16}\\$?\\s*([0-9]+(?:\\.[0-9]{2})?)`, 'i');
    const match = text.match(pattern);
    if (match?.[1]) return match[1];
  }
  return '';
}

export function parseOcrText(rawText: string, imageUri: string): ExtractedFields {
  const text = rawText.replace(/\s+/g, ' ').trim();
  const merchant =
    MERCHANTS.find((name) => text.toLowerCase().includes(name.toLowerCase().replace("'", ''))) ??
    firstMatch(text, [/merchant[:\s]+([A-Za-z0-9'&.\- ]{3,40})/i]);

  const date = firstMatch(text, [
    /(\d{4}-\d{2}-\d{2})/,
    /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})/i,
    /(\d{1,2}\/\d{1,2}\/\d{2,4})/,
  ]);

  const time = firstMatch(text, [/(\d{1,2}:\d{2}\s*[AP]M)/i, /(\d{1,2}:\d{2})/]);

  const tip = moneyAfter(text, ['customer tip', 'tip', 'tips']);
  const basePay = moneyAfter(text, ['doordash pay', 'dash pay', 'base pay', 'dasher pay']);
  const total = moneyAfter(text, ['total earnings', 'order total', 'total']);

  const amounts = [...text.matchAll(/\$?\s*([0-9]+\.[0-9]{2})/g)].map((match) => match[1]);
  const inferredTotal = total || amounts[0] || '';
  const inferredTip = tip || (amounts.length > 1 ? amounts[amounts.length - 1] : '');
  const inferredBase =
    basePay ||
    (inferredTotal && inferredTip ? round2(parseMoney(inferredTotal) - parseMoney(inferredTip)).toFixed(2) : amounts[1] || '');

  return {
    merchant: merchant === 'McDonalds' ? "McDonald's" : merchant,
    date: normalizeDate(date),
    time: normalizeTime(time),
    basePay: inferredBase,
    tip: inferredTip,
    total: inferredTotal,
    dashTime: firstMatch(text, [/dash time[:\s]+([0-9]+h\s*[0-9]+m)/i]),
    activeTime: firstMatch(text, [/active time[:\s]+([0-9]+h\s*[0-9]+m)/i]),
    rawText,
    imageUri,
  };
}

function normalizeDate(value: string): string {
  if (!value) return '2024-05-19';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return '2024-05-19';
}

function normalizeTime(value: string): string {
  if (!value) return '18:00';
  const match = value.match(/(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (!match) return '18:00';
  let hours = Number(match[1]);
  const minutes = match[2];
  const suffix = match[3]?.toUpperCase();
  if (suffix === 'PM' && hours < 12) hours += 12;
  if (suffix === 'AM' && hours === 12) hours = 0;
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}
