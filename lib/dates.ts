import type { DateRange, Period } from './types';

export const SAMPLE_WEEK: DateRange = { start: '2024-05-13', end: '2024-05-19' };

export function parseISODate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function startOfWeek(iso: string): string {
  const date = parseISODate(iso);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return toISODate(date);
}

export function endOfWeek(iso: string): string {
  return addDays(startOfWeek(iso), 6);
}

export function startOfMonth(iso: string): string {
  const date = parseISODate(iso);
  return toISODate(new Date(date.getFullYear(), date.getMonth(), 1));
}

export function endOfMonth(iso: string): string {
  const date = parseISODate(iso);
  return toISODate(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

export function startOfYear(iso: string): string {
  return `${iso.slice(0, 4)}-01-01`;
}

export function endOfYear(iso: string): string {
  return `${iso.slice(0, 4)}-12-31`;
}

export function rangeForPeriod(anchor: string, period: Period): DateRange {
  if (period === 'day') return { start: anchor, end: anchor };
  if (period === 'week') return { start: startOfWeek(anchor), end: endOfWeek(anchor) };
  if (period === 'month') return { start: startOfMonth(anchor), end: endOfMonth(anchor) };
  return { start: startOfYear(anchor), end: endOfYear(anchor) };
}

export function shiftRange(range: DateRange, direction: -1 | 1, period: Period): DateRange {
  if (period === 'day') {
    const next = addDays(range.start, direction);
    return { start: next, end: next };
  }
  if (period === 'week') {
    return {
      start: addDays(range.start, direction * 7),
      end: addDays(range.end, direction * 7),
    };
  }
  if (period === 'month') {
    const date = parseISODate(range.start);
    date.setMonth(date.getMonth() + direction);
    const start = toISODate(date);
    return { start: startOfMonth(start), end: endOfMonth(start) };
  }
  const year = Number(range.start.slice(0, 4)) + direction;
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

export function previousRange(range: DateRange): DateRange {
  const start = parseISODate(range.start);
  const end = parseISODate(range.end);
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  return { start: addDays(range.start, -days), end: addDays(range.end, -days) };
}

export function inRange(date: string, range: DateRange): boolean {
  return date >= range.start && date <= range.end;
}

export function eachDate(range: DateRange): string[] {
  const dates: string[] = [];
  let cursor = range.start;
  while (cursor <= range.end) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export function formatRangeLabel(range: DateRange): string {
  const start = parseISODate(range.start);
  const end = parseISODate(range.end);
  const startLabel = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const endLabel = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  if (range.start === range.end) {
    return start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return `${startLabel} - ${endLabel}`;
}

export function formatDayHeading(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export function weekdayShort(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-US', { weekday: 'short' });
}

export function weekdayLong(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-US', { weekday: 'long' });
}
