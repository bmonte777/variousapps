// idb (IndexedDB) in the tests: an in-memory database per device (each device imports its own copy).
export async function openDB(_name, _v, opts) {
  const stores = new Map();
  const db = {
    createObjectStore(name, o) {
      const s = { key: o.keyPath, rows: new Map(), createIndex() {} };
      stores.set(name, s);
      return s;
    },
    getAll: async (n) => [...stores.get(n).rows.values()].map((x) => structuredClone(x)),
    get: async (n, k) => structuredClone(stores.get(n).rows.get(k)),
    put: async (n, v) => void stores.get(n).rows.set(v[stores.get(n).key], structuredClone(v)),
    delete: async (n, k) => void stores.get(n).rows.delete(k),
    clear: async (n) => void stores.get(n).rows.clear(),
    transaction(n) {
      const s = stores.get(n);
      return { store: { put: (v) => s.rows.set(v[s.key], structuredClone(v)), delete: (k) => s.rows.delete(k) }, done: Promise.resolve() };
    },
  };
  opts?.upgrade?.(db);
  return db;
}
