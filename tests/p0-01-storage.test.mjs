import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(join(root, rel)).href);

const { memoryBackend } = await load('lib/storageBackend.ts');
const {
  loadAccount,
  commitAccount,
  exportAccount,
  restoreAccount,
  createEmptyAccount,
} = await load('lib/storageService.ts');
const { createSqliteBackend } = await load('lib/storageSqliteBackend.ts');
const { createSessionGuard } = await load('lib/storageSession.ts');
const { reduceImportBatch } = await load('lib/importBatch.ts');
const { emptyData } = await load('lib/seed.ts');
const { encodeEnvelope } = await load('lib/storageSchema.ts');

const current = () => true;
const account = 'acct-a';
const slots = {
  legacy: 'dashinsight.account.acct-a.v1',
  versioned: 'dashinsight.account.acct-a.v2',
  marker: 'dashinsight.account.acct-a.migrated.v1',
};

function payload(overrides = {}) {
  return { ...emptyData(), ...overrides };
}

function delivery(total, id = String(total)) {
  return {
    id,
    merchant: 'Test',
    date: '2027-01-01',
    time: '10:00',
    basePay: total,
    tip: 0,
    total,
    status: 'completed',
    source: 'import',
  };
}

function wrapSqlite(db) {
  return {
    async execAsync(sql) {
      db.exec(sql);
    },
    async runAsync(sql, params = []) {
      db.prepare(sql).run(...params);
    },
    async getFirstAsync(sql, params = []) {
      return db.prepare(sql).get(...params) ?? null;
    },
    async getAllAsync(sql, params = []) {
      return db.prepare(sql).all(...params);
    },
  };
}

test('classifies missing, corrupt, legacy, sample, unsupported and blocks writes', async () => {
  const cases = [
    [null, 'missing'],
    ['{', 'corrupt'],
    ['{}', 'legacy'],
    [JSON.stringify(payload()), 'legacy'],
    [encodeEnvelope({}), 'corrupt'],
    [encodeEnvelope(payload({ sampleLoaded: true })), 'sample'],
    ['{"schemaVersion":2}', 'unsupported'],
  ];
  for (const [raw, status] of cases) {
    const db = memoryBackend(raw === null ? [] : [[slots.versioned, raw === JSON.stringify(payload()) || raw === '{}' || raw === '{' ? raw : raw]]);
    if (raw === '{}' || raw === '{' || raw === JSON.stringify(payload())) {
      db.map.clear();
      db.map.set(slots.legacy, raw);
    }
    const loaded = await loadAccount(db, account);
    assert.equal(loaded.status, status, String(raw));
    if (status !== 'missing') {
      await assert.rejects(commitAccount(db, account, current, { kind: 'update', apply: (d) => d }));
    }
  }
});

test('legacy is not migrated on open and migrates only after confirmation', async () => {
  const raw = JSON.stringify(payload({ deliveries: [delivery(10, 'keep-1')] }));
  const db = memoryBackend([[slots.legacy, raw]]);
  assert.equal((await loadAccount(db, account)).status, 'legacy');
  assert.equal(db.map.get(slots.legacy), raw);
  assert.equal(db.map.has(slots.versioned), false);
  await commitAccount(db, account, current, { kind: 'migrate', expectedRaw: raw, confirmed: true });
  const loaded = await loadAccount(db, account);
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.data.deliveries[0].id, 'keep-1');
  assert.equal(db.map.get(slots.legacy), raw);
  assert.equal(JSON.parse(db.map.get(slots.versioned)).schemaVersion, 1);
});

test('batch updates persist $10+$20+$30 and survive concurrent writers', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => ({ ...latest, deliveries: [...latest.deliveries, delivery(10), delivery(20), delivery(30)] }),
  });
  const sum = async () => (await loadAccount(db, account)).data.deliveries.reduce((a, d) => a + d.total, 0);
  assert.equal(await sum(), 60);
  await Promise.all([40, 50].map((n) => commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => ({ ...latest, deliveries: [...latest.deliveries, delivery(n)] }),
  })));
  assert.equal(await sum(), 150);
});

test('recovery preserves exact strings and caps at three', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  for (let i = 0; i < 4; i++) {
    const raw = '  {é🚗\r\n' + i;
    db.map.set(slots.versioned, raw);
    await commitAccount(db, account, current, { kind: 'recover', expectedRaw: raw, confirmed: true, data: payload() });
    assert.equal((await loadAccount(db, account)).status, 'ok');
  }
  const archives = [...db.map].filter(([k]) => k.startsWith('dashinsight.account.acct-a.corrupt.')).map(([, v]) => v);
  assert.deepEqual(archives, [1, 2, 3].map((i) => '  {é🚗\r\n' + i));
});

test('archive write failure rolls back recovery', async () => {
  const db = memoryBackend([[slots.versioned, '{']]);
  db.fail = 'dashinsight.account.acct-a.corrupt.';
  const originalPut = db.transact.bind(db);
  db.transact = async (key, fn) => originalPut(key, async (tx) => fn({
    ...tx,
    put: async (k, v) => {
      if (k.startsWith('dashinsight.account.acct-a.corrupt.')) throw new Error('archive write failed');
      return tx.put(k, v);
    },
  }));
  await assert.rejects(commitAccount(db, account, current, {
    kind: 'recover', expectedRaw: '{', confirmed: true, data: payload(),
  }));
  assert.equal(db.map.get(slots.versioned), '{');
});

test('session invalidated during mutation does not persist', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  const before = db.map.get(slots.versioned);
  let valid = true;
  await assert.rejects(commitAccount(db, account, () => valid, {
    kind: 'update',
    apply: (latest) => {
      valid = false;
      return latest;
    },
  }));
  assert.equal(db.map.get(slots.versioned), before);
});

test('A to B to A suppresses stale loads', async () => {
  const guard = createSessionGuard();
  const first = guard.transition('acct-a');
  guard.transition('acct-b');
  const back = guard.transition('acct-a');
  assert.equal(guard.isCurrent(first), false);
  assert.equal(guard.isCurrent(back), true);
});

test('import batch dedupes, flags ambiguous times, and does not invent offers or substitute totals', async () => {
  const latest = payload({
    deliveries: [delivery(12, 'pre-1')],
    sessions: [{ id: 's-pre', date: '2026-12-31', dashMinutes: 10, activeMinutes: 8, total: 12, dashKey: '2026-12-31|09:00|10:00|12.00' }],
  });
  const drafts = [
    {
      date: '2027-01-01', startTime: '10:00', endTime: '11:00', total: '60.00', basePay: '40', tip: '20',
      dashMinutes: '60', activeMinutes: '40', offers: '', deliveryCount: '3', reimbursement: false, inProgress: false,
      rawText: '', imageUri: '',
      merchants: [
        { name: 'A', amount: '10.00' },
        { name: 'B', amount: '20.00' },
        { name: 'C', amount: '30.00' },
      ],
    },
    {
      date: '2027-01-01', startTime: '10:00', endTime: '11:00', total: '60.00', basePay: '40', tip: '20',
      dashMinutes: '60', activeMinutes: '40', offers: '', deliveryCount: '3', reimbursement: false, inProgress: false,
      rawText: '', imageUri: '',
      merchants: [
        { name: 'A', amount: '10.00' },
        { name: 'B', amount: '20.00' },
        { name: 'C', amount: '30.00' },
      ],
    },
    {
      date: '2027-01-02', startTime: '', endTime: '', total: '15.00', basePay: '15', tip: '0',
      dashMinutes: '20', activeMinutes: '10', offers: '', deliveryCount: '1', reimbursement: false, inProgress: false,
      rawText: '', imageUri: '',
      merchants: [{ name: 'Missing', amount: '' }],
    },
    {
      date: '2027-01-03', startTime: '12:00', endTime: '13:00', total: '30.00', basePay: '20', tip: '10',
      dashMinutes: '40', activeMinutes: '20', offers: '', deliveryCount: '2', reimbursement: false, inProgress: false,
      rawText: '', imageUri: '',
      merchants: [
        { name: 'Split A', amount: '10.00' },
        { name: 'Split B', amount: '' },
      ],
    },
  ];
  const first = reduceImportBatch(latest, drafts);
  assert.equal(first.saved, 2);
  assert.deepEqual(first.savedIndexes, [0, 2]);
  assert.equal(first.duplicates, 1);
  assert.equal(first.skipped, 1);
  assert.equal(first.ambiguous, 1);
  assert.equal(first.next.offers.length, 0);
  assert.equal(first.next.deliveries.some((d) => d.total === 15 && d.merchant === 'Missing'), true);
  assert.equal(first.next.deliveries.some((d) => d.merchant === 'Split A' || d.merchant === 'Split B'), false);
  assert.equal(first.next.deliveries.filter((d) => d.id !== 'pre-1').reduce((a, d) => a + d.total, 0), 75);
  assert.equal(first.next.deliveries.some((d) => d.id === 'pre-1'), true);
  const retry = reduceImportBatch(first.next, drafts);
  assert.equal(retry.saved, 0);
  assert.equal(retry.next.deliveries.length, first.next.deliveries.length);
});

test('sqlite adapter cold restart retains $60 alongside preexisting rows', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dashinsight-sqlite-'));
  const file = join(dir, 'dashinsight.db');
  try {
    const first = new DatabaseSync(file);
    const backend = await createSqliteBackend(wrapSqlite(first));
    backend.transact = backend.transact.bind(backend);
    await createEmptyAccount(backend, account, current);
    await commitAccount(backend, account, current, {
      kind: 'update',
      apply: (latest) => ({
        ...latest,
        deliveries: [delivery(5, 'pre-1'), ...latest.deliveries],
      }),
    });
    await commitAccount(backend, account, current, {
      kind: 'update',
      apply: (latest) => ({
        ...latest,
        deliveries: [delivery(10), delivery(20), delivery(30), ...latest.deliveries],
      }),
    });
    first.close();

    const second = new DatabaseSync(file);
    const reopened = await createSqliteBackend(wrapSqlite(second));
    const loaded = await loadAccount(reopened, account);
    assert.equal(loaded.status, 'ok');
    assert.equal(loaded.data.deliveries.some((d) => d.id === 'pre-1' && d.total === 5), true);
    assert.equal(loaded.data.deliveries.filter((d) => d.id !== 'pre-1').reduce((a, d) => a + d.total, 0), 60);
    second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('sqlite interruption rolls back', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dashinsight-sqlite-int-'));
  const file = join(dir, 'dashinsight.db');
  try {
    const db = new DatabaseSync(file);
    const backend = await createSqliteBackend(wrapSqlite(db));
    await createEmptyAccount(backend, account, current);
    const before = (await loadAccount(backend, account)).raw;
    await assert.rejects(backend.transact(slots.versioned, async (tx) => {
      await tx.put(slots.versioned, 'interrupted');
      throw new Error('interrupted');
    }));
    assert.equal((await loadAccount(backend, account)).raw, before);
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('export and restore into a disposable account', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => ({ ...latest, deliveries: [delivery(10), delivery(20), delivery(30)] }),
  });
  const dump = await exportAccount(db, account);
  assert.equal(Object.keys(dump).some((key) => key.includes('session') || key.includes('password')), false);
  await restoreAccount(db, 'acct-restore', dump, current);
  const restored = await loadAccount(db, 'acct-restore');
  assert.equal(restored.status, 'ok');
  assert.equal(restored.data.deliveries.reduce((a, d) => a + d.total, 0), 60);
});

test('restore rejects mixed-account dumps and leaves unrelated accounts unchanged', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => ({ ...latest, deliveries: [delivery(10), delivery(20), delivery(30)] }),
  });
  await createEmptyAccount(db, 'acct-b', current);
  await commitAccount(db, 'acct-b', current, {
    kind: 'update',
    apply: (latest) => ({ ...latest, deliveries: [delivery(5, 'keep-b')] }),
  });
  const dump = await exportAccount(db, account);
  const mixed = { ...dump, ...(await exportAccount(db, 'acct-b')) };
  const beforeB = db.map.get('dashinsight.account.acct-b.v2');
  await assert.rejects(restoreAccount(db, 'acct-restore', mixed, current));
  assert.equal((await loadAccount(db, 'acct-restore')).status, 'missing');
  assert.equal(db.map.get('dashinsight.account.acct-b.v2'), beforeB);
  assert.equal((await loadAccount(db, 'acct-b')).data.deliveries[0].id, 'keep-b');
});

test('restore writes only destination keys and preserves existing earnings on failure', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => ({ ...latest, deliveries: [delivery(60, 'keep-a')] }),
  });
  await createEmptyAccount(db, 'acct-b', current);
  const beforeA = db.map.get(slots.versioned);
  const dump = await exportAccount(db, account);
  await assert.rejects(restoreAccount(db, account, dump, current));
  assert.equal(db.map.get(slots.versioned), beforeA);
  await restoreAccount(db, 'acct-restore', dump, current);
  assert.equal([...db.map.keys()].filter((key) => key.startsWith('dashinsight.account.acct-restore.')).length > 0, true);
  assert.equal([...db.map.keys()].some((key) => key.startsWith('dashinsight.account.acct-a.') && key.includes('acct-restore')), false);
  assert.equal((await loadAccount(db, 'acct-b')).status, 'ok');
  assert.equal(db.map.get(slots.versioned), beforeA);
  const originalPut = db.transact.bind(db);
  db.transact = async (key, fn) => originalPut(key, async (tx) => fn({
    ...tx,
    put: async (k, v) => {
      if (k.startsWith('dashinsight.account.acct-fail.')) throw new Error('restore write failed');
      return tx.put(k, v);
    },
  }));
  await assert.rejects(restoreAccount(db, 'acct-fail', dump, current));
  assert.equal((await loadAccount(db, 'acct-fail')).status, 'missing');
  assert.equal(db.map.get(slots.versioned), beforeA);
  assert.equal((await loadAccount(db, account)).data.deliveries[0].total, 60);
});

test('sign-out during commit is rejected by a stale capability', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  const guard = createSessionGuard();
  const captured = guard.transition(account);
  guard.transition(null);
  await assert.rejects(commitAccount(db, account, () => guard.isCurrent(captured), {
    kind: 'update',
    apply: (latest) => ({ ...latest, deliveries: [delivery(10)] }),
  }));
  assert.equal((await loadAccount(db, account)).data.deliveries.length, 0);
});
