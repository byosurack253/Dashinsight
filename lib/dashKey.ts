export function normalizeClock(value: string): string {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*([AP]M)?$/i);
  if (!match) return value.trim();
  let hours = Number(match[1]);
  const minutes = match[2];
  const suffix = match[3]?.toUpperCase();
  if (suffix === 'PM' && hours < 12) hours += 12;
  if (suffix === 'AM' && hours === 12) hours = 0;
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

export function dashDuplicateKey(date: string, startTime: string, endTime: string, total: number): string {
  return `${date}|${normalizeClock(startTime)}|${normalizeClock(endTime)}|${total.toFixed(2)}`;
}

export function dashAlreadyLoggedLabel(date: string, startTime: string, endTime: string, total: number): string {
  const start = startTime || 'no start time';
  const end = endTime || 'no end time';
  return `Already logged: ${date || 'no date'}, ${start}–${end}, $${total.toFixed(2)}. This dash was not counted again.`;
}

export type DashDuplicateMatch = 'exact' | 'possible' | 'none';

interface DuplicateRow {
  date?: string;
  startTime?: string;
  endTime?: string;
  total?: number;
  dashKey?: string;
}

function rowKey(row: DuplicateRow): string | null {
  if (row.dashKey) return row.dashKey;
  if (!row.date || row.total === undefined) return null;
  return dashDuplicateKey(row.date, row.startTime ?? '', row.endTime ?? '', row.total);
}

function incompleteTimes(startTime: string | undefined, endTime: string | undefined): boolean {
  return !startTime || !endTime;
}

export function findDashDuplicate(
  data: { sessions: DuplicateRow[]; deliveries: DuplicateRow[] },
  date: string,
  startTime: string,
  endTime: string,
  total: number,
): DashDuplicateMatch {
  const key = dashDuplicateKey(date, startTime, endTime, total);
  const rows = [...data.sessions, ...data.deliveries];
  if (rows.some((row) => rowKey(row) === key)) return 'exact';
  const incomingIncomplete = incompleteTimes(startTime, endTime);
  const possible = data.sessions.some((session) => {
    if (session.date !== date) return false;
    if ((session.total ?? 0).toFixed(2) !== total.toFixed(2)) return false;
    return incomingIncomplete || incompleteTimes(session.startTime, session.endTime);
  });
  return possible ? 'possible' : 'none';
}

export function dashPossibleDuplicateLabel(date: string, startTime: string, endTime: string, total: number): string {
  const start = startTime || 'no start time';
  const end = endTime || 'no end time';
  return `Possible duplicate: ${date || 'no date'}, ${start}–${end}, $${total.toFixed(2)}. Saved and flagged for review.`;
}
