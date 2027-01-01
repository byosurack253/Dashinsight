import { sql } from './db';

export interface HotspotReport {
  area: string;
  occurredAt: string;
  lat?: number;
  lon?: number;
}

export interface HotspotSummary {
  area: string;
  recentOrderCount: number;
  freshestAt: string;
  freshness: string;
  lat?: number;
  lon?: number;
}

const MAX_AGE_MS = 3 * 60 * 60 * 1000;
const STREET = /\b(st|street|ave|avenue|rd|road|blvd|drive|dr|ln|lane|way|court|ct|hwy|highway|apt|suite)\b/i;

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
  const rows = await sql<{ area: string; occurred_at: Date | string; lat: number | null; lon: number | null }>(
    `select area, occurred_at, lat, lon
     from hotspot_reports
     where occurred_at >= now() - interval '3 hours'
       and occurred_at <= now() + interval '5 minutes'
     order by occurred_at desc
     limit 500`,
  );
  return rows.map((row) => ({
    area: row.area,
    occurredAt: new Date(row.occurred_at).toISOString(),
    lat: row.lat ?? undefined,
    lon: row.lon ?? undefined,
  }));
}

export function freshnessLabel(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes === 1) return '1 min ago';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
}

function roundCoord(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.round(value * 100) / 100;
}

async function geocodeArea(area: string): Promise<{ lat: number; lon: number } | null> {
  const apiKey = process.env.TOMTOM_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  try {
    const url = new URL(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(area)}.json`);
    url.searchParams.set('key', apiKey);
    url.searchParams.set('limit', '1');
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const data = (await response.json()) as { results?: Array<{ position?: { lat?: number; lon?: number } }> };
    const lat = roundCoord(data.results?.[0]?.position?.lat);
    const lon = roundCoord(data.results?.[0]?.position?.lon);
    if (lat === undefined || lon === undefined) return null;
    return { lat, lon };
  } catch {
    return null;
  }
}

export async function addHotspotReport(
  areaInput: string,
  occurredAtInput: string,
  latInput?: unknown,
  lonInput?: unknown,
): Promise<{ ok: true } | { ok: false; reason: string }> {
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
  let lat = roundCoord(latInput);
  let lon = roundCoord(lonInput);
  if (lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    const geocoded = await geocodeArea(area);
    lat = geocoded?.lat;
    lon = geocoded?.lon;
  }
  await sql(
    `insert into hotspot_reports (area, occurred_at, lat, lon)
     values ($1, $2, $3, $4)`,
    [area, occurredAt, lat ?? null, lon ?? null],
  );
  await sql(`delete from hotspot_reports where occurred_at < now() - interval '3 hours'`);
  return { ok: true };
}

export async function listHotspots(): Promise<HotspotSummary[]> {
  const reports = await loadReports();
  const groups = new Map<string, { area: string; count: number; freshestAt: string; lat?: number; lon?: number }>();
  for (const report of reports) {
    const key = report.area.toLowerCase();
    const current = groups.get(key);
    if (!current) {
      groups.set(key, { area: report.area, count: 1, freshestAt: report.occurredAt, lat: report.lat, lon: report.lon });
      continue;
    }
    current.count += 1;
    if (report.occurredAt > current.freshestAt) {
      current.freshestAt = report.occurredAt;
      if (report.lat !== undefined && report.lon !== undefined) {
        current.lat = report.lat;
        current.lon = report.lon;
      }
    } else if (current.lat === undefined && report.lat !== undefined && report.lon !== undefined) {
      current.lat = report.lat;
      current.lon = report.lon;
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || b.freshestAt.localeCompare(a.freshestAt))
    .map((group) => ({
      area: group.area,
      recentOrderCount: group.count,
      freshestAt: group.freshestAt,
      freshness: freshnessLabel(group.freshestAt),
      lat: group.lat,
      lon: group.lon,
    }));
}
