import type { Backend, Tx } from './storageBackend';

export interface SqliteLike {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: unknown[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, params?: unknown[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: unknown[]): Promise<T[]>;
  withExclusiveTransactionAsync?(task: (txn: SqliteLike) => Promise<void>): Promise<void>;
}

async function ensureSchema(db: SqliteLike): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS kv (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
}

function wrap(db: SqliteLike): Tx {
  return {
    async readRaw(key) {
      const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
      return row?.value ?? null;
    },
    async put(key, raw) {
      await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [key, raw]);
    },
    async keys(prefix) {
      const rows = await db.getAllAsync<{ key: string }>('SELECT key FROM kv WHERE substr(key, 1, ?) = ?', [
        prefix.length,
        prefix,
      ]);
      return rows.map((row) => row.key);
    },
    async remove(key) {
      await db.runAsync('DELETE FROM kv WHERE key = ?', [key]);
    },
  };
}

export async function createSqliteBackend(db: SqliteLike): Promise<Backend> {
  await ensureSchema(db);
  const txApi = wrap(db);
  return {
    readRaw: (key) => txApi.readRaw(key),
    async transact(_key, fn) {
      let result!: Awaited<ReturnType<typeof fn>>;
      if (db.withExclusiveTransactionAsync) {
        await db.withExclusiveTransactionAsync(async (txn) => {
          result = await fn(wrap(txn));
        });
        return result;
      }
      await db.execAsync('BEGIN IMMEDIATE');
      try {
        result = await fn(txApi);
        await db.execAsync('COMMIT');
        return result;
      } catch (error) {
        try {
          await db.execAsync('ROLLBACK');
        } catch {
          // Preserve the original failure if rollback also fails.
        }
        throw error;
      }
    },
  };
}
