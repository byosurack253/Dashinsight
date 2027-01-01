import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(join(root, rel)).href);

const { memoryBackend } = await load('lib/storageBackend.ts');
const { loadAccount, commitAccount, createEmptyAccount } = await load('lib/storageService.ts');
const { createSqliteBackend } = await load('lib/storageSqliteBackend.ts');
const { reduceImportBatch } = await load('lib/importBatch.ts');
const { emptyData } = await load('lib/seed.ts');
const { encodeEnvelope } = await load('lib/storageSchema.ts');

const current = () => true;
const account = 'acct-import';

function draft(total, ...amounts) {
  return {
    date: '2027-01-01',
    total: String(total),
    startTime: '09:00',
    endTime: '10:00',
    merchants: amounts.map((amount) => ({ name: 'Test', amount: String(amount) })),
    basePay: '',
    tip: '',
    dashMinutes: '',
    activeMinutes: '',
    offers: '',
    deliveryCount: '',
    reimbursement: false,
    inProgress: false,
    rawText: '',
    imageUri: '',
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

async function commitImport(db, drafts) {
  let report = null;
  const before = await loadAccount(db, account);
  if (before.status !== 'ok') throw new Error('Read only');
  const preview = reduceImportBatch(before.data, drafts);
  if (!preview.saved) return preview;
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => {
      report = reduceImportBatch(latest, drafts);
      return report.saved ? report.next : latest;
    },
  });
  return report;
}

test('corrected single-merchant totals, multi-merchant cents, duplicates, and preexisting $5 retain $65', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => reduceImportBatch(latest, [draft(5)]).next,
  });
  const writesBefore = [...db.map.keys()].length;
  const result = await commitImport(db, [draft(10, '99'), draft(20), draft(30, '10', '20'), draft(10)]);
  assert.deepEqual(result.savedIndexes, [0, 1, 2]);
  assert.equal(result.saved, 3);
  const loaded = await loadAccount(db, account);
  assert.equal(loaded.status, 'ok');
  assert.deepEqual(loaded.data.sessions.map((session) => session.total), [30, 20, 10, 5]);
  assert.equal(loaded.data.deliveries.reduce((sum, row) => sum + row.total, 0), 65);
  assert.equal(loaded.data.offers.length, 0);
  const retry = await commitImport(db, [draft(20)]);
  assert.equal(retry.saved, 0);
  assert.equal([...db.map.keys()].length, writesBefore);
  assert.equal((await loadAccount(db, account)).data.deliveries.reduce((sum, row) => sum + row.total, 0), 65);
});

test('reject mismatched or unreadable splits, allow corrected cents and explicit zero', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  const before = db.map.get('dashinsight.account.acct-import.v2');
  const invalid = await commitImport(db, [draft(30, '10', ''), draft(30, '10', '10'), draft(30, '10', '20oops')]);
  assert.equal(invalid.saved, 0);
  assert.equal(invalid.notes.length, 3);
  assert.equal(db.map.get('dashinsight.account.acct-import.v2'), before);
  const saved = await commitImport(db, [draft(30, '10.12', '19.88', '0')]);
  assert.equal(saved.saved, 1);
  assert.deepEqual(
    (await loadAccount(db, account)).data.deliveries.map((row) => row.total),
    [10.12, 19.88, 0],
  );
});

for (const raw of ['', '{', '{}', encodeEnvelope({ ...emptyData(), sampleLoaded: true })]) {
  test('blocks writes after bad load ' + String(raw).slice(0, 12), async () => {
    const key = raw === '{}' ? 'dashinsight.account.acct-import.v1' : 'dashinsight.account.acct-import.v2';
    const db = memoryBackend([[key, raw]]);
    const loaded = await loadAccount(db, account);
    assert.notEqual(loaded.status, 'ok');
    await assert.rejects(commitImport(db, [draft(10)]));
    await assert.rejects(commitAccount(db, account, current, { kind: 'update', apply: () => emptyData() }));
    assert.equal(db.map.get(key), raw);
  });
}

test('failed write preserves existing earnings and does not publish a new total', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => reduceImportBatch(latest, [draft(5)]).next,
  });
  const before = db.map.get('dashinsight.account.acct-import.v2');
  db.fail = 'dashinsight.account.acct-import.v2';
  await assert.rejects(commitImport(db, [draft(10)]));
  assert.equal(db.map.get('dashinsight.account.acct-import.v2'), before);
  assert.equal((await loadAccount(db, account)).data.deliveries.reduce((sum, row) => sum + row.total, 0), 5);
});

test('failed readback after a dropped write leaves the previous record', async () => {
  const db = memoryBackend();
  await createEmptyAccount(db, account, current);
  await commitAccount(db, account, current, {
    kind: 'update',
    apply: (latest) => reduceImportBatch(latest, [draft(5)]).next,
  });
  const before = db.map.get('dashinsight.account.acct-import.v2');
  const original = db.transact.bind(db);
  db.transact = async (key, fn) => original(key, async (tx) => fn({
    ...tx,
    put: async () => {},
  }));
  await assert.rejects(commitImport(db, [draft(10)]));
  db.transact = original;
  assert.equal(db.map.get('dashinsight.account.acct-import.v2'), before);
  assert.equal((await loadAccount(db, account)).data.deliveries.reduce((sum, row) => sum + row.total, 0), 5);
});

test('three distinct dashes on an empty account total $60 after reload', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dashinsight-import-'));
  const file = join(dir, 'dashinsight.db');
  try {
    const first = new DatabaseSync(file);
    const backend = await createSqliteBackend(wrapSqlite(first));
    await createEmptyAccount(backend, account, current);
    const result = await commitImport(backend, [draft(10), draft(20), draft(30)]);
    assert.equal(result.saved, 3);
    first.close();
    const second = new DatabaseSync(file);
    const reopened = await createSqliteBackend(wrapSqlite(second));
    const loaded = await loadAccount(reopened, account);
    assert.equal(loaded.status, 'ok');
    assert.equal(loaded.data.sessions.length, 3);
    assert.equal(loaded.data.deliveries.reduce((sum, row) => sum + row.total, 0), 60);
    second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('import UI keeps unsuccessful drafts, blocks duplicate submit, and does not invent offers', () => {
  const importSrc = readFileSync(join(root, 'app/import.tsx'), 'utf8');
  const providerSrc = readFileSync(join(root, 'context/AppProvider.tsx'), 'utf8');
  const batchSrc = readFileSync(join(root, 'lib/importBatch.ts'), 'utf8');
  assert.equal(importSrc.includes('savingRef'), true);
  assert.equal(importSrc.includes('savedIndexes'), true);
  assert.equal(importSrc.includes('Drafts were kept'), true);
  assert.equal(importSrc.includes('uses the Total above'), true);
  assert.equal(providerSrc.includes('Storage busy'), true);
  assert.equal(providerSrc.includes('accepted: true'), false);
  assert.equal(batchSrc.includes('accepted: true'), false);
  assert.equal(providerSrc.includes('loadData('), false);
  assert.equal(providerSrc.includes('saveData('), false);
});
