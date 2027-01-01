const store = globalThis.__DASH_TEST_STORE__ ?? (globalThis.__DASH_TEST_STORE__ = new Map());
const delays = globalThis.__DASH_TEST_DELAYS__ ?? (globalThis.__DASH_TEST_DELAYS__ = { get: 0, set: 0 });
const failures = globalThis.__DASH_TEST_FAILURES__ ?? (globalThis.__DASH_TEST_FAILURES__ = { get: false, set: false });

function wait(ms) {
  return ms ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

const AsyncStorage = {
  async getItem(key) {
    await wait(delays.get);
    if (failures.get) throw new Error('storage denied');
    return store.has(key) ? store.get(key) : null;
  },
  async setItem(key, value) {
    await wait(delays.set);
    if (failures.set) throw new Error('storage denied');
    store.set(key, String(value));
  },
  async removeItem(key) {
    store.delete(key);
  },
  async getAllKeys() {
    return [...store.keys()];
  },
  async multiGet(keys) {
    return keys.map((key) => [key, store.has(key) ? store.get(key) : null]);
  },
  async clear() {
    store.clear();
  },
};

export default AsyncStorage;
export { AsyncStorage };
