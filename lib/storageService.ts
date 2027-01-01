import { emptyData } from './seed';
import type { AppData } from './types';
import type { Backend, Tx } from './storageBackend';
import {
  accountSlots,
  isCredentialKey,
  isRecognizedSlot,
  parseAccountKey,
} from './storageKeys';
import { encodeEnvelope, parseAndValidate, previewLegacy, type Read } from './storageSchema';

export type { Read } from './storageSchema';
export { accountKey } from './storageKeys';
export { parseAndValidate } from './storageSchema';

const tails = new Map<string, Promise<void>>();

async function serialize<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const result = (tails.get(key) ?? Promise.resolve()).then(fn);
  const tail = result.then(
    () => {},
    () => {},
  );
  tails.set(key, tail);
  try {
    return await result;
  } finally {
    if (tails.get(key) === tail) tails.delete(key);
  }
}

type Mode =
  | { kind: 'update'; apply: (latest: AppData) => AppData }
  | { kind: 'create'; data: AppData }
  | { kind: 'recover'; expectedRaw: string; data: AppData; confirmed: true }
  | { kind: 'migrate'; expectedRaw: string; confirmed: true };

function parseMarkerOriginal(marker: string | null): string | null {
  if (marker === null) return null;
  try {
    const parsed = JSON.parse(marker) as { original?: unknown };
    return typeof parsed.original === 'string' ? parsed.original : marker;
  } catch {
    return marker;
  }
}

async function readAccount(tx: Pick<Tx, 'readRaw'>, accountId: string): Promise<Read> {
  const slots = accountSlots(accountId);
  const versioned = await tx.readRaw(slots.versioned);
  const marker = await tx.readRaw(slots.marker);
  const legacy = await tx.readRaw(slots.legacy);
  if (versioned !== null) {
    const parsed = parseAndValidate(versioned);
    const original = parseMarkerOriginal(marker);
    if (original !== null && legacy !== null && legacy !== original) {
      return { status: 'conflict', raw: versioned };
    }
    return parsed;
  }
  if (marker !== null) {
    return { status: 'unavailable', error: new Error('Versioned record missing after migration') };
  }
  if (legacy !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(legacy);
    } catch {
      return { status: 'corrupt', raw: legacy, error: 'syntax' };
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.hasOwn(parsed, 'schemaVersion')) {
      return parseAndValidate(legacy);
    }
    return { status: 'legacy', raw: legacy };
  }
  return { status: 'missing' };
}

export async function load(db: Backend, key: string): Promise<Read> {
  try {
    return parseAndValidate(await db.readRaw(key));
  } catch (error) {
    return { status: 'unavailable', error };
  }
}

export async function loadAccount(db: Backend, accountId: string): Promise<Read> {
  try {
    return await readAccount(db, accountId);
  } catch (error) {
    return { status: 'unavailable', error };
  }
}

async function rotateArchives(tx: Tx, prefix: string, raw: string): Promise<void> {
  const history = (await tx.keys(prefix)).filter((k) => k.startsWith(prefix)).sort();
  const last = history.at(-1);
  const time = last ? Math.max(Date.now(), Date.parse(last.slice(prefix.length)) + 1) : Date.now();
  const archive = prefix + new Date(time).toISOString();
  if ((await tx.readRaw(archive)) !== null) throw new Error('Archive collision');
  await tx.put(archive, raw);
  if ((await tx.readRaw(archive)) !== raw) throw new Error('Archive mismatch');
  for (const old of history.slice(0, -2)) await tx.remove(old);
}

export function commit(db: Backend, key: string, current: () => boolean, mode: Mode | { kind: 'update'; apply: (latest: AppData) => AppData }) {
  const check = () => {
    if (!current()) throw new Error('Stale session');
  };
  return serialize(key, async () => {
    check();
    const encoded = await db.transact(key, async (tx) => {
      const before = parseAndValidate(await tx.readRaw(key));
      check();
      let next: AppData;
      if (mode.kind === 'update') {
        if (before.status !== 'ok') throw new Error('Read only');
        next = mode.apply(before.data);
      } else if (mode.kind === 'create') {
        if (before.status !== 'missing') throw new Error('Record exists');
        next = mode.data;
      } else if (mode.kind === 'recover') {
        if (!mode.confirmed || before.status !== 'corrupt' || before.raw !== mode.expectedRaw) {
          throw new Error('Recovery blocked');
        }
        await rotateArchives(tx, key + '.corrupt.', before.raw);
        next = mode.data;
      } else {
        throw new Error('Unsupported commit');
      }
      const raw = encodeEnvelope(next);
      if (parseAndValidate(raw).status !== 'ok') throw new Error('Invalid payload');
      check();
      await tx.put(key, raw);
      if ((await tx.readRaw(key)) !== raw) throw new Error('Write mismatch');
      check();
      return raw;
    });
    if ((await db.readRaw(key)) !== encoded) throw new Error('Commit unconfirmed');
    check();
    return encoded;
  });
}

export function commitAccount(db: Backend, accountId: string, current: () => boolean, mode: Mode) {
  const slots = accountSlots(accountId);
  const check = () => {
    if (!current()) throw new Error('Stale session');
  };
  return serialize(slots.prefix, async () => {
    check();
    const encoded = await db.transact(slots.prefix, async (tx) => {
      const before = await readAccount(tx, accountId);
      check();
      if (before.status === 'unavailable') throw before.error instanceof Error ? before.error : new Error('Unavailable');
      let next: AppData;
      if (mode.kind === 'update') {
        if (before.status !== 'ok') throw new Error('Read only');
        next = mode.apply(before.data);
      } else if (mode.kind === 'create') {
        if (before.status !== 'missing') throw new Error('Record exists');
        next = mode.data;
      } else if (mode.kind === 'recover') {
        if (!mode.confirmed || before.status !== 'corrupt' || before.raw !== mode.expectedRaw) {
          throw new Error('Recovery blocked');
        }
        await rotateArchives(tx, slots.archivePrefix, before.raw);
        next = mode.data;
      } else {
        if (!mode.confirmed || before.status !== 'legacy' || before.raw !== mode.expectedRaw) {
          throw new Error('Migration blocked');
        }
        const preview = previewLegacy(before.raw);
        if (!preview.ok) throw new Error('Migration blocked');
        const backupKey = slots.backupPrefix + new Date().toISOString();
        await tx.put(backupKey, before.raw);
        if ((await tx.readRaw(backupKey)) !== before.raw) throw new Error('Backup mismatch');
        if ((await tx.readRaw(slots.legacy)) !== mode.expectedRaw) throw new Error('Original changed');
        next = preview.data;
        const marker = JSON.stringify({ kind: 'migrated', original: before.raw });
        await tx.put(slots.marker, marker);
        if ((await tx.readRaw(slots.marker)) !== marker) throw new Error('Marker mismatch');
        if ((await tx.readRaw(slots.legacy)) !== before.raw) throw new Error('Legacy slot changed');
      }
      const raw = encodeEnvelope(next);
      if (parseAndValidate(raw).status !== 'ok') throw new Error('Invalid payload');
      check();
      await tx.put(slots.versioned, raw);
      if ((await tx.readRaw(slots.versioned)) !== raw) throw new Error('Write mismatch');
      check();
      return raw;
    });
    if ((await db.readRaw(slots.versioned)) !== encoded) throw new Error('Commit unconfirmed');
    check();
    return encoded;
  });
}

export async function createEmptyAccount(db: Backend, accountId: string, current: () => boolean): Promise<string> {
  return commitAccount(db, accountId, current, { kind: 'create', data: emptyData() });
}

function ownedRecognizedKeys(keys: string[], accountId: string): string[] {
  return keys.filter((key) => {
    const parsed = parseAccountKey(key);
    return parsed?.accountId === accountId && isRecognizedSlot(parsed.suffix) && !isCredentialKey(key);
  });
}

export async function exportAccount(db: Backend, accountId: string): Promise<Record<string, string>> {
  const slots = accountSlots(accountId);
  return db.transact(slots.prefix, async (tx) => {
    const keys = ownedRecognizedKeys(await tx.keys(slots.prefix), accountId).sort();
    const dump: Record<string, string> = {};
    for (const key of keys) {
      const raw = await tx.readRaw(key);
      if (raw !== null) dump[key] = raw;
    }
    return dump;
  });
}

interface PlannedRestore {
  sourceId: string;
  writes: [string, string][];
  payload: AppData;
}

function plannedRestoreWrites(accountId: string, dump: Record<string, string>): PlannedRestore {
  const destination = accountSlots(accountId);
  const sourceIds = new Set<string>();
  const writes: [string, string][] = [];
  let versionedRaw: string | null = null;
  for (const [key, raw] of Object.entries(dump)) {
    if (typeof raw !== 'string') throw new Error('Restore rejected: backup records must be strings');
    if (isCredentialKey(key)) throw new Error('Restore rejected: backup contains a credential field');
    const parsed = parseAccountKey(key);
    if (!parsed || !isRecognizedSlot(parsed.suffix)) {
      throw new Error('Restore rejected: backup contains an unrecognized slot');
    }
    sourceIds.add(parsed.accountId);
    writes.push([key, raw]);
    if (parsed.suffix === 'v2') versionedRaw = raw;
  }
  if (!writes.length) throw new Error('Restore rejected: backup has no account records');
  if (sourceIds.size !== 1) throw new Error('Restore rejected: mixed-account backup');
  const sourceId = [...sourceIds][0]!;
  if (versionedRaw === null) throw new Error('Restore rejected: legacy-only backups stay in raw recovery');
  let envelope: unknown;
  try {
    envelope = JSON.parse(versionedRaw);
  } catch {
    throw new Error('Restore rejected: versioned record is not valid JSON');
  }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    throw new Error('Restore rejected: versioned record has an invalid shape');
  }
  const schemaVersion = (envelope as { schemaVersion?: unknown }).schemaVersion;
  if (schemaVersion !== 1) throw new Error('Restore rejected: unsupported schema version');
  const parsed = parseAndValidate(versionedRaw);
  if (parsed.status !== 'ok') throw new Error('Restore rejected: versioned record failed validation');
  const source = accountSlots(sourceId);
  return {
    sourceId,
    payload: parsed.data,
    writes: writes.map(([key, raw]) => {
      const owned = parseAccountKey(key);
      if (!owned || owned.accountId !== sourceId || !key.startsWith(source.prefix)) {
        throw new Error('Restore rejected: key is outside the source account');
      }
      const rewritten = destination.prefix + owned.suffix;
      if (parseAccountKey(rewritten)?.accountId !== accountId) {
        throw new Error('Restore rejected: key is outside the destination account');
      }
      return [rewritten, raw];
    }),
  };
}

function sameGoals(left: AppData['goals'], right: AppData['goals']): boolean {
  return (
    left.weeklyEarnings === right.weeklyEarnings &&
    left.weeklyDeliveries === right.weeklyDeliveries &&
    left.dailyEarnings === right.dailyEarnings &&
    left.costPerMile === right.costPerMile
  );
}

async function destinationRestoreMode(
  tx: Tx,
  accountId: string,
): Promise<{ kind: 'fresh' } | { kind: 'goals'; goals: AppData['goals'] }> {
  const slots = accountSlots(accountId);
  const owned = ownedRecognizedKeys(await tx.keys(slots.prefix), accountId);
  const existing = await readAccount(tx, accountId);
  if (existing.status === 'missing' && owned.length === 0) return { kind: 'fresh' };
  if (existing.status !== 'ok') throw new Error('Restore requires an empty destination account');
  if (owned.some((key) => parseAccountKey(key)?.suffix !== 'v2')) {
    throw new Error('Restore cannot overwrite histories, markers, or archives');
  }
  const data = existing.data;
  if (data.deliveries.length || data.sessions.length || data.offers.length || data.sampleLoaded) {
    throw new Error('Restore requires an empty destination account');
  }
  if (sameGoals(data.goals, emptyData().goals)) return { kind: 'fresh' };
  return { kind: 'goals', goals: data.goals };
}

export async function restoreAccount(
  db: Backend,
  accountId: string,
  dump: Record<string, string>,
  current: () => boolean,
): Promise<void> {
  const slots = accountSlots(accountId);
  const planned = plannedRestoreWrites(accountId, dump);
  const check = () => {
    if (!current()) throw new Error('Stale session');
  };
  await serialize(slots.prefix, async () => {
    check();
    await db.transact(slots.prefix, async (tx) => {
      const mode = await destinationRestoreMode(tx, accountId);
      const writes = planned.writes.map(([key, raw]) => {
        if (mode.kind === 'goals' && key === slots.versioned) {
          return [key, encodeEnvelope({ ...planned.payload, goals: mode.goals })] as [string, string];
        }
        return [key, raw] as [string, string];
      });
      for (const [rewritten, raw] of writes) {
        await tx.put(rewritten, raw);
        if ((await tx.readRaw(rewritten)) !== raw) throw new Error('Restore mismatch');
      }
      const loaded = await readAccount(tx, accountId);
      if (loaded.status !== 'ok') throw new Error('Restore rejected: restored account failed validation');
      check();
    });
  });
}

export function previewLegacyRecord(raw: string) {
  return previewLegacy(raw);
}
