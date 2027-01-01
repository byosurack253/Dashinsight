import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('web adapter fails closed when IndexedDB is unavailable', async () => {
  const storage = await import(pathToFileURL(join(root, 'lib/storage.web.ts')).href);
  const loaded = await storage.loadAccountData('acct-a');
  assert.equal(loaded.status, 'unavailable');
  await assert.rejects(storage.updateAccountData('acct-a', () => true, (data) => data));
});

test('out-of-order loads keep the later generation', async () => {
  const { createSessionGuard } = await import(pathToFileURL(join(root, 'lib/storageSession.ts')).href);
  const guard = createSessionGuard();
  const first = guard.transition('acct-a');
  await new Promise((resolve) => setTimeout(resolve, 20));
  const second = guard.retry();
  assert.equal(guard.isCurrent(first), false);
  assert.equal(guard.isCurrent(second), true);
});
