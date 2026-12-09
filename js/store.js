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
  // iOS can lose Blobs kept in IndexedDB ("The object can not be found here."), so images and PDFs are stored as raw bytes
  // ({ __bytes: ArrayBuffer, type }) and turned back into Blobs when read. Older records that still hold a Blob are read as before.
  async function pack(obj) {
    const o = { ...obj }; for (const k of Object.keys(o)) if (k[0] === '_') delete o[k]; // _lazy, _img, _fixing are session-only
    for (const k of Object.keys(o)) if (o[k] instanceof Blob) o[k] = { __bytes: await o[k].arrayBuffer(), type: o[k].type || '' };
    return o;
  }
  function unpack(o) {
    if (!o || typeof o !== 'object') return o;
    for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === 'object' && v.__bytes instanceof ArrayBuffer) o[k] = new Blob([v.__bytes], { type: v.type || '' }); }
    return o;
  }
  const unpackAll = a => (a || []).map(unpack);
  return {
    uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    put: async (s, obj) => {
      const p = await pack(obj);
      if (obj && obj._lazy && obj.blob == null) { const ex = await tx(s, 'readonly', os => req(os.get(obj.id))); p.blob = ex ? ex.blob : null; }
      await tx(s, 'readwrite', os => req(os.put(p))); return obj;
    },
    // photos for a job without their full-size image (thumbnails only), one record at a time so memory stays low
    photosLight: (pid) => tx('photos', 'readonly', os => new Promise((res, rej) => {
      const out = [], c = os.index('projectId').openCursor(pid);
      c.onsuccess = () => { const cur = c.result; if (!cur) return res(out); const v = cur.value; const o = {}; for (const k of Object.keys(v)) if (k !== 'blob') o[k] = v[k]; o._lazy = true; o._img = v.blob instanceof Blob ? 'blob' : v.blob && v.blob.__bytes ? 'bytes' : 'none'; out.push(unpack(o)); cur.continue(); };
      c.onerror = () => rej(c.error);
    })),
    get: (s, id) => tx(s, 'readonly', os => req(os.get(id))).then(unpack),
    del: (s, id) => tx(s, 'readwrite', os => req(os.delete(id))),
    all: (s) => tx(s, 'readonly', os => req(os.getAll())).then(unpackAll),
    byProject: (s, pid) => tx(s, 'readonly', os => req(os.index('projectId').getAll(pid))).then(unpackAll),
    // One-off: rewrite records that still hold Blobs as raw bytes. Returns counts of records moved and of images the phone can no longer read.
    async migrateBlobs() {
      const out = { moved: 0, lost: 0 };
      for (const st of ['photos', 'plans', 'sources']) {
        const raw = await tx(st, 'readonly', os => req(os.getAll()));
        for (const r of raw) {
          const keys = Object.keys(r).filter(k => r[k] instanceof Blob); if (!keys.length) continue;
          const o = { ...r }; let bad = false;
          for (const k of keys) { try { o[k] = { __bytes: await r[k].arrayBuffer(), type: r[k].type || '' }; } catch (e) { bad = true; o[k] = null; if (k !== 'thumb') o.lostImage = true; } }
          if (bad) out.lost++; else out.moved++;
          if (!bad) await tx(st, 'readwrite', os => req(os.put(o)));
        }
      }
      return out;
    },
    async persist() {
      try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
      return false;
    },
    async usage() {
      try { const e = await navigator.storage.estimate(); return e; } catch (e) { return null; }
    }
  };
})();
