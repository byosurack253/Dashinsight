import { mkdir, readFile, writeFile } from 'fs/promises';
import path from 'path';

export interface HotspotReport {
  area: string;
  occurredAt: string;
}

export interface HotspotSummary {
  area: string;
  recentOrderCount: number;
  freshestAt: string;
  freshness: string;
}

const STORE = path.join(process.cwd(), '.data', 'hotspots.json');
const MAX_AGE_MS = 3 * 60 * 60 * 1000;
const STREET = /\b(st|street|ave|avenue|rd|road|blvd|drive|dr|ln|lane|way|court|ct|hwy|highway|apt|suite)\b/i;

let memory: HotspotReport[] = [];
let loaded = false;

export function coarsenArea(input: string): string | null {
  const area = input.trim().replace(/\s+/g, ' ');
  if (area.length < 3 || area.length > 40) return null;
  if (/\d/.test(area) || STREET.test(area)) return null;
  if (/@|https?:/i.test(area)) return null;
  return area;
}

function roundTime(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const rounded = Math.round(date.getTime() / (15 * 60 * 1000)) * 15 * 60 * 1000;
  return new Date(rounded).toISOString();
}

async function loadReports(): Promise<HotspotReport[]> {
  if (loaded) return memory;
  try {
    const raw = await readFile(STORE, 'utf8');
    const parsed = JSON.parse(raw) as HotspotReport[];
    memory = Array.isArray(parsed) ? parsed : [];
  } catch {
    memory = [];
  }
  loaded = true;
  return memory;
}

async function saveReports(reports: HotspotReport[]) {
  memory = reports;
  loaded = true;
  await mkdir(path.dirname(STORE), { recursive: true });
  await writeFile(STORE, JSON.stringify(reports));
}

function fresh(reports: HotspotReport[], now = Date.now()) {
  return reports.filter((report) => {
    const time = new Date(report.occurredAt).getTime();
    return Number.isFinite(time) && now - time <= MAX_AGE_MS && time - now <= 5 * 60 * 1000;
  });
}

export function freshnessLabel(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes === 1) return '1 min ago';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
}

export async function addHotspotReport(areaInput: string, occurredAtInput: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const area = coarsenArea(areaInput);
  const occurredAt = roundTime(occurredAtInput);
  if (!area) {
    return { ok: false, reason: 'Share a neighborhood or area name. Street addresses are not accepted.' };
  }
  if (!occurredAt) {
    return { ok: false, reason: 'The order time could not be read.' };
  }
  const age = Date.now() - new Date(occurredAt).getTime();
  if (age > MAX_AGE_MS || age < -5 * 60 * 1000) {
    return { ok: false, reason: 'Only recent order times can be shared.' };
  }
  const reports = fresh(await loadReports());
  reports.push({ area, occurredAt });
  await saveReports(reports.slice(-500));
  return { ok: true };
}

export async function listHotspots(): Promise<HotspotSummary[]> {
  const reports = fresh(await loadReports());
  const groups = new Map<string, { area: string; count: number; freshestAt: string }>();
  for (const report of reports) {
    const key = report.area.toLowerCase();
    const current = groups.get(key);
    if (!current) {
      groups.set(key, { area: report.area, count: 1, freshestAt: report.occurredAt });
      continue;
    }
    current.count += 1;
    if (report.occurredAt > current.freshestAt) current.freshestAt = report.occurredAt;
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || b.freshestAt.localeCompare(a.freshestAt))
    .map((group) => ({
      area: group.area,
      recentOrderCount: group.count,
      freshestAt: group.freshestAt,
      freshness: freshnessLabel(group.freshestAt),
    }));
}
