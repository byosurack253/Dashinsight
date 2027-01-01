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
