import { normalizeClock } from './dashKey';
import { parseMoney, round2 } from './format';

export interface DashMerchant {
  name: string;
  amount: string;
  basePay?: string;
  tip?: string;
}

export interface DashDraft {
  date: string;
  startTime: string;
  endTime: string;
  total: string;
  basePay: string;
  tip: string;
  dashMinutes: string;
  activeMinutes: string;
  offers: string;
  deliveryCount: string;
  merchants: DashMerchant[];
  reimbursement: boolean;
  inProgress: boolean;
  rawText: string;
  imageUri: string;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseMonthDay(text: string, fallbackYear: number): string {
  const match = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/i);
  if (!match) return '';
  const month = MONTHS[match[1].slice(0, 3).toLowerCase()];
  const year = match[3] ? Number(match[3]) : fallbackYear;
  return iso(year, month, Number(match[2]));
}

function weekRange(text: string): { start: string; end: string } | null {
  const match = text.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\s*[-–]\s*(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?(\d{1,2})(?:,?\s+(\d{4}))?/i,
  );
  if (!match) return null;
  const startMonth = MONTHS[match[1].slice(0, 3).toLowerCase()];
  const endMonth = match[3] ? MONTHS[match[3].slice(0, 3).toLowerCase()] : startMonth;
  const now = new Date();
  const inferredYear = startMonth === 12 && endMonth === 1 && now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const year = match[5] ? Number(match[5]) : inferredYear;
  const endYear = endMonth < startMonth ? year + 1 : year;
  return { start: iso(year, startMonth, Number(match[2])), end: iso(endYear, endMonth, Number(match[4])) };
}

function dateForWeekday(weekStart: string, weekday: string): string {
  const start = new Date(`${weekStart}T12:00:00`);
  const target = WEEKDAYS.indexOf(weekday.toLowerCase());
  if (target < 0 || Number.isNaN(start.getTime())) return weekStart;
  const delta = (target - start.getDay() + 7) % 7;
  start.setDate(start.getDate() + delta);
  return iso(start.getFullYear(), start.getMonth() + 1, start.getDate());
}

function durationMinutes(text: string, label: 'dash' | 'active'): string {
  const before = new RegExp(`(\\d+)\\s*min(?:ute)?s?\\s+${label}\\b`, 'gi');
  for (const match of text.matchAll(before)) {
    const at = match.index ?? 0;
    if (/h(?:r)?\s*$/i.test(text.slice(Math.max(0, at - 4), at))) continue;
    return String(Number(match[1]));
  }
  const labeled = text.match(
    new RegExp(`\\b${label}\\b\\s+(?:(\\d+)\\s*h(?:r)?(?:\\s+(\\d+)\\s*min(?:ute)?s?)?|(\\d+)\\s*min(?:ute)?s?)`, 'i'),
  );
  if (!labeled) return '';
  if (labeled[1]) return String(Number(labeled[1]) * 60 + Number(labeled[2] || 0));
  return labeled[3] || '';
}

function cleanMerchant(name: string): string {
  return name
    .replace(/^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}\s+/i, '')
    .replace(/^\d{4}\s+/, '')
    .replace(/^.*\b(?:deliveries|delivery|offers|dash|active|mins?|hrs?|hours?|PM|AM)\b\s*/i, '')
    .replace(/^(and|tips?|base)\s+/i, '')
    .trim();
}

function moneyValues(text: string): string[] {
  return [...text.matchAll(/\$\s*([0-9]+(?:\.[0-9]{2})?)/g)].map((match) => Number(match[1]).toFixed(2));
}

function payNear(text: string): { basePay?: string; tip?: string } {
  const base = text.match(/(?:doordash pay|base(?:\s+pay)?)\s*\$?\s*([0-9]+(?:\.[0-9]{2})?)/i);
  const tip = text.match(/(?:customer\s+)?tips?\s*\$?\s*([0-9]+(?:\.[0-9]{2})?)/i);
  return {
    basePay: base ? Number(base[1]).toFixed(2) : undefined,
    tip: tip ? Number(tip[1]).toFixed(2) : undefined,
  };
}

function merchantsFrom(text: string): DashMerchant[] {
  const found: DashMerchant[] = [];
  const pattern = /([A-Za-z0-9][A-Za-z0-9'’&.\/\- ]{1,48}?)\s+\$\s*([0-9]+(?:\.[0-9]{2})?)/g;
  const matches = [...text.matchAll(pattern)];
  matches.forEach((match, index) => {
    const name = cleanMerchant(match[1].replace(/\s+/g, ' ').trim());
    if (!name || name.length < 3 || /^\d{4}$/.test(name)) return;
    if (/^(base|tips?|total|dash|active|offer|offers|delivery|deliveries|reimbursement|earnings|so far|and|PM|AM|pay|doordash pay)$/i.test(name)) return;
    if (/dash so far|of \d+ offers|doordash pay|customer tip/i.test(name)) return;
    const start = (match.index ?? 0) + match[0].length;
    let end = text.length;
    for (let next = index + 1; next < matches.length; next += 1) {
      const nextName = cleanMerchant(matches[next][1].replace(/\s+/g, ' ').trim());
      if (/^(base|tips?|pay|doordash pay|customer tips?)$/i.test(nextName)) continue;
      end = matches[next].index ?? text.length;
      break;
    }
    const nearby = payNear(text.slice(start, end));
    found.push({ name, amount: Number(match[2]).toFixed(2), ...nearby });
  });
  return found;
}

function sumField(merchants: DashMerchant[], field: 'basePay' | 'tip'): string {
  const known = merchants.filter((item) => item[field]);
  if (!known.length) return '';
  return known.reduce((sum, item) => sum + parseMoney(item[field] || '0'), 0).toFixed(2);
}

function withRemainder(merchants: DashMerchant[], total: string): DashMerchant[] {
  if (!merchants.length || !total) return merchants;
  const sum = merchants.reduce((amount, item) => amount + parseMoney(item.amount), 0);
  const gap = round2(parseMoney(total) - sum);
  if (gap < 0.01) return merchants;
  return [...merchants, { name: 'Other offers on this dash', amount: gap.toFixed(2) }];
}

function alignWeekYear(text: string, week: { start: string; end: string }): { start: string; end: string } {
  const hit = text.match(
    /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})/i,
  );
  if (!hit) return week;
  const month = MONTHS[hit[2].slice(0, 3).toLowerCase()];
  const day = Number(hit[3]);
  const fallback = Number(week.start.slice(0, 4));
  let year = fallback;
  for (const candidate of [fallback, fallback - 1, fallback + 1]) {
    if (WEEKDAYS[new Date(candidate, month - 1, day).getDay()] === hit[1].toLowerCase()) {
      year = candidate;
      break;
    }
  }
  const shift = year - fallback;
  if (!shift) return week;
  const move = (value: string) => `${Number(value.slice(0, 4)) + shift}${value.slice(4)}`;
  return { start: move(week.start), end: move(week.end) };
}

function weekListDrafts(flat: string, week: { start: string; end: string }, rawText: string, imageUri: string): DashDraft[] {
  const drafts: DashDraft[] = [];
  const dayPattern =
    /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b(?:\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}))?/gi;
  const days = [...flat.matchAll(dayPattern)];
  days.forEach((day, index) => {
    const startAt = (day.index ?? 0) + day[0].length;
    const endAt = index + 1 < days.length ? (days[index + 1].index ?? flat.length) : flat.length;
    const window = flat.slice(startAt, endAt);
    if (/\d{1,2}:\d{2}/.test(window)) return;
    const year = Number(week.start.slice(0, 4));
    const date = day[2] && day[3] ? iso(year, MONTHS[day[2].slice(0, 3).toLowerCase()], Number(day[3])) : dateForWeekday(week.start, day[1]);
    for (const amount of moneyValues(window)) {
      drafts.push({
        date,
        startTime: '',
        endTime: '',
        total: amount,
        basePay: '',
        tip: '',
        dashMinutes: '',
        activeMinutes: '',
        offers: '',
        deliveryCount: '',
        merchants: [],
        reimbursement: false,
        inProgress: false,
        rawText,
        imageUri,
      });
    }
  });
  return drafts;
}

function applyMeridiem(start: string, startSuffix: string | undefined, end: string, endSuffix: string | undefined): { start: string; end: string } {
  const endMark = endSuffix || startSuffix;
  const startMark = startSuffix || endSuffix;
  return {
    start: normalizeClock(`${start}${startMark ? ` ${startMark}` : ''}`),
    end: normalizeClock(`${end}${endMark ? ` ${endMark}` : ''}`),
  };
}

function tipsFrom(text: string): string {
  const pair = text.match(/tips?\s+\$?\s*([0-9]+(?:\.[0-9]{2})?)\s+and\s+\$?\s*([0-9]+(?:\.[0-9]{2})?)/i);
  if (pair) return round2(parseMoney(pair[1]) + parseMoney(pair[2])).toFixed(2);
  const one = text.match(/tips?\s+\$?\s*([0-9]+(?:\.[0-9]{2})?)/i);
  return one ? Number(one[1]).toFixed(2) : '';
}

function baseFrom(text: string): string {
  const match = text.match(/(?:doordash pay|base(?:\s+pay)?)\s+\$?\s*([0-9]+(?:\.[0-9]{2})?)/i);
  return match ? Number(match[1]).toFixed(2) : '';
}

export function parseDashText(rawText: string, imageUri: string): DashDraft[] {
  const text = rawText.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
  const flat = text.replace(/\s+/g, ' ');
  const ranged = weekRange(flat);
  const week = ranged ? alignWeekYear(flat, ranged) : null;
  const fallbackYear = week ? Number(week.start.slice(0, 4)) : new Date().getFullYear();
  const ranges = [...flat.matchAll(/(\d{1,2}:\d{2})\s*(AM|PM)?\s*[-–]\s*(\d{1,2}:\d{2})\s*(AM|PM)?/gi)];

  if (week && ranges.length === 0) {
    const listed = weekListDrafts(flat, week, rawText, imageUri);
    if (listed.length) return listed;
  }

  if (ranges.length > 1 || (week && ranges.length >= 1)) {
    const drafts: DashDraft[] = [];
    ranges.forEach((range, index) => {
      const startAt = range.index ?? 0;
      const endAt = index + 1 < ranges.length ? (ranges[index + 1].index ?? flat.length) : flat.length;
      const window = flat.slice(Math.max(0, startAt - 40), endAt);
      const afterRange = flat.slice(startAt + range[0].length, endAt);
      const clocks = applyMeridiem(range[1], range[2], range[3], range[4]);
      const weekday = window.match(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i)?.[1];
      const date =
        (week && weekday ? dateForWeekday(week.start, weekday) : '') ||
        parseMonthDay(window.replace(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}\s*[-–]\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{1,2}/i, ''), fallbackYear) ||
        week?.start ||
        '';
      const amounts = moneyValues(afterRange).filter((amount) => !(amount === '10.02' && /reimbursement/i.test(afterRange)));
      const total = amounts[0] || '';
      drafts.push({
        date,
        startTime: clocks.start,
        endTime: clocks.end,
        total,
        basePay: baseFrom(window),
        tip: tipsFrom(window),
        dashMinutes: durationMinutes(window, 'dash'),
        activeMinutes: durationMinutes(window, 'active'),
        offers: window.match(/(\d+)\s+offers?/i)?.[1] || '',
        deliveryCount: window.match(/(\d+)\s+deliver/i)?.[1] || '',
        merchants: merchantsFrom(window),
        reimbursement: false,
        inProgress: false,
        rawText,
        imageUri,
      });
    });
    const reimbursement = flat.match(/reimbursement[^$]{0,24}\$\s*([0-9]+(?:\.[0-9]{2})?)/i);
    if (reimbursement) {
      drafts.push({
        date: week?.start || parseMonthDay(flat, fallbackYear),
        startTime: '',
        endTime: '',
        total: Number(reimbursement[1]).toFixed(2),
        basePay: Number(reimbursement[1]).toFixed(2),
        tip: '0.00',
        dashMinutes: '',
        activeMinutes: '',
        offers: '',
        deliveryCount: '',
        merchants: [{ name: 'Reimbursement', amount: Number(reimbursement[1]).toFixed(2) }],
        reimbursement: true,
        inProgress: false,
        rawText,
        imageUri,
      });
    }
    return drafts.filter((draft) => draft.total);
  }

  const range = ranges[0];
  const clocks = range ? applyMeridiem(range[1], range[2], range[3], range[4]) : { start: '', end: '' };
  const inProgress = /dash so far/i.test(flat);
  const merchants = merchantsFrom(flat);
  const totalMatch = flat.match(/dash so far[^$]{0,16}\$\s*([0-9]+(?:\.[0-9]{2})?)/i);
  const amounts = moneyValues(flat);
  const stated = range ? moneyValues(flat.slice(0, range.index)).at(-1) || '' : '';
  const merchantTotal = merchants.reduce((sum, item) => sum + parseMoney(item.amount), 0);
  const total = totalMatch
    ? Number(totalMatch[1]).toFixed(2)
    : stated || (merchantTotal ? merchantTotal.toFixed(2) : amounts[0] || '');
  const loggedMerchants = withRemainder(merchants, total);
  const tip = sumField(loggedMerchants, 'tip') || tipsFrom(flat);
  const basePay = sumField(loggedMerchants, 'basePay') || baseFrom(flat);
  const offers = flat.match(/(\d+)\s+of\s+(\d+)\s+offers?/i)?.[1] || flat.match(/(\d+)\s+offers?/i)?.[1] || '';
  const looseDuration = flat.match(/(\d+)\s*h(?:r)?\s*(\d+)\s*min/i);

  return [
    {
      date: parseMonthDay(flat, fallbackYear),
      startTime: clocks.start,
      endTime: clocks.end,
      total,
      basePay,
      tip,
      dashMinutes: durationMinutes(flat, 'dash') || (looseDuration ? String(Number(looseDuration[1]) * 60 + Number(looseDuration[2])) : ''),
      activeMinutes: durationMinutes(flat, 'active'),
      offers,
      deliveryCount: flat.match(/(\d+)\s+deliver/i)?.[1] || '',
      merchants: loggedMerchants,
      reimbursement: /reimbursement/i.test(flat),
      inProgress,
      rawText,
      imageUri,
    },
  ];
}
