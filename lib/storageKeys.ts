const id = (accountId: string) => typeof accountId === 'string' && accountId.trim().length > 0;

export const ACCOUNT_ROOT = 'dashinsight.account.';

const SLOT_SUFFIX =
  /^(?:v1|v2|migrated\.v1|(?:corrupt|legacy-backup)\.\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)$/;

export function assertAccountId(accountId: string): void {
  if (!id(accountId) || accountId === 'signed-out') throw new Error('Invalid account');
}

export function isRecognizedSlot(suffix: string): boolean {
  return SLOT_SUFFIX.test(suffix);
}

export function accountPrefix(accountId: string): string {
  assertAccountId(accountId);
  return ACCOUNT_ROOT + accountId + '.';
}

export function accountSlotKey(accountId: string, suffix: string): string {
  if (!isRecognizedSlot(suffix)) throw new Error('Unknown account slot');
  return accountPrefix(accountId) + suffix;
}

export function accountKey(accountId: string): string {
  return accountSlotKey(accountId, 'v1');
}

export interface ParsedAccountKey {
  accountId: string;
  suffix: string;
}

export function parseAccountKey(key: string): ParsedAccountKey | null {
  if (typeof key !== 'string' || !key.startsWith(ACCOUNT_ROOT)) return null;
  const rest = key.slice(ACCOUNT_ROOT.length);
  const suffixes = ['migrated.v1', 'v2', 'v1'];
  for (const suffix of suffixes) {
    const token = '.' + suffix;
    if (rest.endsWith(token) && rest.length > token.length) {
      return { accountId: rest.slice(0, -token.length), suffix };
    }
  }
  const archive = rest.match(/^(.*)\.((?:corrupt|legacy-backup)\.\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)$/);
  if (archive?.[1] && archive[2] && isRecognizedSlot(archive[2])) {
    return { accountId: archive[1], suffix: archive[2] };
  }
  return null;
}

export interface AccountSlots {
  accountId: string;
  prefix: string;
  legacy: string;
  versioned: string;
  marker: string;
  archivePrefix: string;
  backupPrefix: string;
}

export function accountSlots(accountId: string): AccountSlots {
  const prefix = accountPrefix(accountId);
  return {
    accountId,
    prefix,
    legacy: prefix + 'v1',
    versioned: prefix + 'v2',
    marker: prefix + 'migrated.v1',
    archivePrefix: prefix + 'corrupt.',
    backupPrefix: prefix + 'legacy-backup.',
  };
}

export function isCredentialKey(key: string): boolean {
  return (
    key.startsWith('dashinsight.session') ||
    key.startsWith('dashinsight.accounts') ||
    key.includes('token') ||
    key.includes('password')
  );
}

export function recordsFromExport(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Restore rejected: backup is not an object');
  }
  const parsed = value as { records?: unknown };
  const source =
    parsed.records && typeof parsed.records === 'object' && !Array.isArray(parsed.records)
      ? parsed.records
      : value;
  const records: Record<string, string> = {};
  for (const [key, raw] of Object.entries(source as Record<string, unknown>)) {
    if (typeof raw !== 'string') throw new Error('Restore rejected: backup records must be strings');
    records[key] = raw;
  }
  return records;
}
