const id = (accountId: string) => typeof accountId === 'string' && accountId.trim().length > 0;

export function assertAccountId(accountId: string): void {
  if (!id(accountId) || accountId === 'signed-out') throw new Error('Invalid account');
}

export function accountKey(accountId: string): string {
  assertAccountId(accountId);
  return 'dashinsight.account.' + accountId + '.v1';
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
  assertAccountId(accountId);
  const prefix = 'dashinsight.account.' + accountId;
  return {
    accountId,
    prefix,
    legacy: prefix + '.v1',
    versioned: prefix + '.v2',
    marker: prefix + '.migrated.v1',
    archivePrefix: prefix + '.corrupt.',
    backupPrefix: prefix + '.legacy-backup.',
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
