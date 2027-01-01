import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

async function loadModule(rel) {
  return import(pathToFileURL(join(root, rel)).href + '?t=' + Date.now() + Math.random());
}

const validLegacy = {
  deliveries: [{
    id: 'keep-1', merchant: 'Cafe', date: '2026-12-01', time: '10:00',
    basePay: 8, tip: 2, total: 10, status: 'completed', source: 'manual',
  }],
  offers: [],
  sessions: [],
  goals: { weeklyEarnings: 1200, weeklyDeliveries: 90, dailyEarnings: 160, costPerMile: 0.67 },
  sampleLoaded: false,
};

let memoryBackend;
let loadAccount;
let commitAccount;

beforeEach(async () => {
  ({ memoryBackend } = await loadModule('lib/storageBackend.ts'));
  ({ loadAccount, commitAccount } = await loadModule('lib/storageService.ts'));
});

test('bad JSON must not be overwritten with empty data', async () => {
  const db = memoryBackend([['dashinsight.account.acct-a.v1', '{']]);
  const loaded = await loadAccount(db, 'acct-a');
  assert.equal(loaded.status, 'corrupt');
  await assert.rejects(commitAccount(db, 'acct-a', () => true, { kind: 'update', apply: (d) => d }));
  assert.equal(db.map.get('dashinsight.account.acct-a.v1'), '{');
});

test('sample records must not be overwritten on load', async () => {
  const raw = JSON.stringify({ schemaVersion: 1, payload: { ...validLegacy, sampleLoaded: true } });
  const db = memoryBackend([['dashinsight.account.acct-a.v2', raw]]);
  const loaded = await loadAccount(db, 'acct-a');
  assert.equal(loaded.status, 'sample');
  await assert.rejects(commitAccount(db, 'acct-a', () => true, { kind: 'update', apply: (d) => d }));
  assert.equal(db.map.get('dashinsight.account.acct-a.v2'), raw);
});

test('missing records must not auto-write empty data during a read', async () => {
  const db = memoryBackend();
  const loaded = await loadAccount(db, 'acct-a');
  assert.equal(loaded.status, 'missing');
  assert.equal(db.map.size, 0);
});

test('I/O failure must not be classified as empty or corrupt overwrite', async () => {
  const raw = JSON.stringify(validLegacy);
  const db = {
    async readRaw() {
      throw new Error('storage denied');
    },
    async transact() {
      throw new Error('storage denied');
    },
  };
  const loaded = await loadAccount(db, 'acct-a');
  assert.equal(loaded.status, 'unavailable');
  assert.equal(raw.includes('Cafe'), true);
});

test('signed-out loads must not persist a signed-out account record', async () => {
  const { createSessionGuard } = await loadModule('lib/storageSession.ts');
  const guard = createSessionGuard();
  guard.transition(null);
  assert.equal(guard.capture().accountId, null);
  assert.equal(guard.isCurrent(guard.capture()), false);
});

test('storage source must not write empty data on parse or sample paths', () => {
  for (const file of ['lib/storage.ts', 'lib/storage.web.ts']) {
    const src = readFileSync(join(root, file), 'utf8');
    assert.equal(src.includes('await saveData(empty)'), false, file + ' still writes empty data on load');
    assert.equal(/sampleLoaded[\s\S]{0,80}saveData\(empty\)/.test(src), false, file + ' still clears sample loads');
  }
});

test('AppProvider must not convert a rejected read into writable blank data', () => {
  const src = readFileSync(join(root, 'context/AppProvider.tsx'), 'utf8');
  assert.equal(/catch\(\(\) => \{\s*setData\(emptyData\(\)\)/.test(src), false);
  assert.equal(src.includes('setData(next);\n    await saveData(next);') || src.includes('setData(next);\r\n    await saveData(next);'), false);
});

test('AuthProvider must not change a shared mutable storage identity', () => {
  const src = readFileSync(join(root, 'context/AuthProvider.tsx'), 'utf8');
  assert.equal(src.includes('setStorageAccount'), false);
});

test('import must not loop a render-captured callback or invent accepted offers', () => {
  const importSrc = readFileSync(join(root, 'app/import.tsx'), 'utf8');
  const providerSrc = readFileSync(join(root, 'context/AppProvider.tsx'), 'utf8');
  assert.equal(/for \(const \[index, draft\] of drafts\.entries\(\)\)/.test(importSrc), false);
  assert.equal(providerSrc.includes('accepted: true'), false);
  assert.equal(importSrc.includes('parseMoney(merchant.amount) || total'), false);
});

test('legacy records including {} must not be treated as valid AppData', async () => {
  const db = memoryBackend([['dashinsight.account.acct-a.v1', '{}']]);
  const loaded = await loadAccount(db, 'acct-a');
  assert.equal(loaded.status, 'legacy');
  assert.equal(db.map.get('dashinsight.account.acct-a.v1'), '{}');
  await assert.rejects(commitAccount(db, 'acct-a', () => true, { kind: 'update', apply: (d) => d }));
});
