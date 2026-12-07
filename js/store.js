/* IndexedDB storage. Everything stays on the device. */
const DB = (() => {
  const NAME = 'pp-dilapp', VER = 1;
  const STORES = ['projects', 'buildings', 'levels', 'plans', 'sources', 'photos'];
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = () => {
        const db = r.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) {
            const os = db.createObjectStore(s, { keyPath: 'id' });
            if (s !== 'projects') os.createIndex('projectId', 'projectId');
          }
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const os = t.objectStore(store);
      let out;
      Promise.resolve(fn(os)).then(v => { out = v; });
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Storage aborted (device storage may be full)'));
    });
  }
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return {
    uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    put: (s, obj) => tx(s, 'readwrite', os => req(os.put(obj))).then(() => obj),
    get: (s, id) => tx(s, 'readonly', os => req(os.get(id))),
    del: (s, id) => tx(s, 'readwrite', os => req(os.delete(id))),
    all: (s) => tx(s, 'readonly', os => req(os.getAll())),
    byProject: (s, pid) => tx(s, 'readonly', os => req(os.index('projectId').getAll(pid))),
    async persist() {
      try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
      return false;
    },
    async usage() {
      try { const e = await navigator.storage.estimate(); return e; } catch (e) { return null; }
    }
  };
})();
