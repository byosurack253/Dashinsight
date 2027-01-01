export interface Tx {
  readRaw(key: string): Promise<string | null>;
  put(key: string, raw: string): Promise<void>;
  keys(prefix: string): Promise<string[]>;
  remove(key: string): Promise<void>;
}

export interface Backend {
  readRaw(key: string): Promise<string | null>;
  transact<T>(key: string, fn: (tx: Tx) => Promise<T>): Promise<T>;
}

export function memoryBackend(initial: Iterable<[string, string]> = []): Backend & { map: Map<string, string>; fail?: string } {
  const map = new Map(initial);
  const backend: Backend & { map: Map<string, string>; fail?: string } = {
    map,
    async readRaw(key) {
      return map.has(key) ? map.get(key)! : null;
    },
    async transact(_key, fn) {
      const copy = new Map(map);
      const out = await fn({
        readRaw: async (k) => (copy.has(k) ? copy.get(k)! : null),
        put: async (k, v) => {
          if (backend.fail === k) throw new Error('write failed');
          copy.set(k, v);
        },
        keys: async (prefix) => [...copy.keys()].filter((k) => k.startsWith(prefix)),
        remove: async (k) => {
          copy.delete(k);
        },
      });
      map.clear();
      copy.forEach((value, key) => map.set(key, value));
      return out;
    },
  };
  return backend;
}
