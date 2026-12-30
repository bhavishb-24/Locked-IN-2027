/* IndexedDB wrapper. One database, one object store per kind of record.
   Every store uses keyPath "id". Stores that hold dated records also get a "date" index
   (dates are local YYYY-MM-DD strings). */

const DB_NAME = "glowup2027";
const DB_VERSION = 1;

export const STORES = {
  kv: false,          // settings and misc single values {id, value}
  habits: false,      // {id, name, emoji, color, auto, order}
  completions: true,  // {id:`${habitId}|${date}`, habitId, date}
  photos: true,       // progress photos {id: date, date, blob, ts}
  blobs: false,       // meal / win photos {id, blob}
  workouts: true,     // finished workouts
  stretches: true,    // finished stretch routines
  food: true,         // food log entries
  customFoods: false, // user-defined foods
  water: true,        // {id: date, date, glasses}
  weight: true,       // {id: date, date, lb}
  journal: true,      // mood check-ins {id:"mood|date", kind:"mood", date, ts, mood, note} + legacy entries {id, date, ts, prompt, text, mood}
  stings: true,       // {id: date, date, v}
  unsent: false,      // {id, ts, text}
  goals: false,       // 2027 goals
  wins: true,         // wins wall
  study: true,        // study sessions {id, date, minutes, uid}
  xplog: true,        // XP awards {id (idempotency key), date, amt, reason}
  badges: false,      // unlocked badges {id, ts}
  social: true,       // social/weekly challenge completions
};

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, dated] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) {
          const os = db.createObjectStore(name, { keyPath: "id" });
          if (dated) os.createIndex("date", "date", { unique: false });
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/** Run fn(store) inside a transaction and resolve with the request result. */
async function tx(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const os = t.objectStore(store);
    let result;
    const req = fn(os);
    if (req) req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const get = (store, id) => tx(store, "readonly", (os) => os.get(id));
export const put = (store, obj) => tx(store, "readwrite", (os) => os.put(obj));
export const del = (store, id) => tx(store, "readwrite", (os) => os.delete(id));
export const all = (store) => tx(store, "readonly", (os) => os.getAll());
export const keys = (store) => tx(store, "readonly", (os) => os.getAllKeys());
export const count = (store) => tx(store, "readonly", (os) => os.count());
export const clear = (store) => tx(store, "readwrite", (os) => os.clear());

/** All records in a dated store for one date. */
export const byDate = (store, date) =>
  tx(store, "readonly", (os) => os.index("date").getAll(IDBKeyRange.only(date)));

/** All records in a dated store between two dates inclusive. */
export const range = (store, from, to) =>
  tx(store, "readonly", (os) => os.index("date").getAll(IDBKeyRange.bound(from, to)));

/** Write many records in one transaction. */
export async function putMany(store, list) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, "readwrite");
    const os = t.objectStore(store);
    for (const o of list) os.put(o);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

/* Key/value helpers */
export async function kvGet(key, fallback = null) {
  const r = await get("kv", key);
  return r === undefined ? fallback : r.value;
}
export const kvSet = (key, value) => put("kv", { id: key, value });

/** Delete the whole database (used by "Reset all data"). */
export async function wipe() {
  try { (await openDB()).close(); } catch (e) { /* ignore */ }
  dbPromise = null;
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}
