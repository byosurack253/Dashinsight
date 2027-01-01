import { createIdbBackend, resetIdbBackendForTests } from '../lib/storageIdbBackend';
import {
  commitAccount,
  createEmptyAccount,
  exportAccount,
  loadAccount,
  restoreAccount,
} from '../lib/storageService';

const account = 'acct-web';

function delivery(total: number, id = String(total)) {
  return {
    id,
    merchant: 'Test',
    date: '2027-01-01',
    time: '10:00',
    basePay: total,
    tip: 0,
    total,
    status: 'completed' as const,
    source: 'manual' as const,
  };
}

async function db() {
  return createIdbBackend();
}

(globalThis as unknown as { dashinsightTest: unknown }).dashinsightTest = {
  async reset() {
    resetIdbBackendForTests();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase('dashinsight-kv');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
    localStorage.clear();
  },
  async seedLegacy() {
    localStorage.setItem(
      'dashinsight.account.acct-web.v1',
      JSON.stringify({
        deliveries: [delivery(5, 'pre-1')],
        offers: [],
        sessions: [],
        goals: { weeklyEarnings: 1200, weeklyDeliveries: 90, dailyEarnings: 160, costPerMile: 0.67 },
        sampleLoaded: false,
      }),
    );
  },
  async load() {
    return loadAccount(await db(), account);
  },
  async createEmpty() {
    return createEmptyAccount(await db(), account, () => true);
  },
  async add(total: number) {
    return commitAccount(await db(), account, () => true, {
      kind: 'update',
      apply: (latest) => ({ ...latest, deliveries: [delivery(total), ...latest.deliveries] }),
    });
  },
  async migrate(expectedRaw: string) {
    return commitAccount(await db(), account, () => true, { kind: 'migrate', expectedRaw, confirmed: true });
  },
  async exportDump() {
    return exportAccount(await db(), account);
  },
  async restore(dump: Record<string, string>) {
    return restoreAccount(await db(), 'acct-web-restore', dump, () => true);
  },
  async loadRestore() {
    return loadAccount(await db(), 'acct-web-restore');
  },
  async interrupt() {
    const backend = await db();
    const before = await loadAccount(backend, account);
    try {
      await backend.transact('dashinsight.account.acct-web', async (tx) => {
        await tx.put('dashinsight.account.acct-web.v2', 'interrupted');
        throw new Error('interrupted');
      });
      return { rolledBack: false, before };
    } catch {
      const after = await loadAccount(backend, account);
      return { rolledBack: after.status === before.status && (after as { raw?: string }).raw === (before as { raw?: string }).raw };
    }
  },
};
