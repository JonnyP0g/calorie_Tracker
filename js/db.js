/**
 * Local storage layer. IndexedDB object stores:
 *  - customFoods: anything the user adds themselves, plus anything picked
 *    from an online search result (cached here so it's instant next time)
 *  - logEntries: each logged instance of eating something, on a given day/meal
 *  - templates: a saved named set of log entries (e.g. "usual breakfast")
 *    that can be replayed onto any day in one tap
 *  - weightEntries: one weight reading per day
 */

const DB_NAME = 'calorie-tracker';
const DB_VERSION = 2;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('customFoods')) {
        const store = db.createObjectStore('customFoods', { keyPath: 'id', autoIncrement: true });
        store.createIndex('barcode', 'barcode', { unique: false });
        store.createIndex('name', 'name', { unique: false });
      }
      if (!db.objectStoreNames.contains('logEntries')) {
        const store = db.createObjectStore('logEntries', { keyPath: 'id', autoIncrement: true });
        store.createIndex('dayKey', 'dayKey', { unique: false });
      }
      if (!db.objectStoreNames.contains('templates')) {
        db.createObjectStore('templates', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('weightEntries')) {
        const store = db.createObjectStore('weightEntries', { keyPath: 'id', autoIncrement: true });
        store.createIndex('dayKey', 'dayKey', { unique: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, storeName, mode) {
  return db.transaction(storeName, mode).objectStore(storeName);
}

/** YYYY-MM-DD in local time, used as the index key for a day's entries. */
function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const Store = {
  _dbPromise: null,

  db() {
    if (!this._dbPromise) this._dbPromise = openDb();
    return this._dbPromise;
  },

  // ---------------- custom foods ----------------

  async addCustomFood(food) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'customFoods', 'readwrite');
      const req = store.add({ ...food, createdAt: new Date().toISOString() });
      req.onsuccess = () => resolve(req.result); // new id
      req.onerror = () => reject(req.error);
    });
  },

  async allCustomFoods() {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'customFoods', 'readonly');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async findCustomFoodByBarcode(barcode) {
    const all = await this.allCustomFoods();
    return all.find((f) => f.barcode === barcode) || null;
  },

  async deleteCustomFood(id) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'customFoods', 'readwrite');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  // ---------------- log entries ----------------

  async addLogEntry(entry) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'logEntries', 'readwrite');
      const req = store.add(entry);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async deleteLogEntry(id) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'logEntries', 'readwrite');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  /** Changes only the quantity of an existing log entry — the nutrient
   * snapshot stays as originally logged, matching how a fresh log works. */
  async updateLogEntryGrams(id, grams) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'logEntries', 'readwrite');
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const entry = getReq.result;
        if (!entry) return resolve(null);
        entry.gramsConsumed = grams;
        const putReq = store.put(entry);
        putReq.onsuccess = () => resolve(entry);
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  },

  /** Most recently logged distinct foods, newest first, for quick re-adding
   * without typing a search. */
  async getRecentFoods(limit = 10) {
    const all = await this.getAllLogEntries();
    all.sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
    const seen = new Set();
    const recent = [];
    for (const e of all) {
      const key = `${e.foodIsCustom ? 'c' : 'x'}-${e.foodId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      recent.push(e);
      if (recent.length >= limit) break;
    }
    return recent;
  },

  async getLogEntriesForDay(date) {
    const db = await this.db();
    const key = dayKey(date);
    return new Promise((resolve, reject) => {
      const store = tx(db, 'logEntries', 'readonly');
      const idx = store.index('dayKey');
      const req = idx.getAll(key);
      req.onsuccess = () => resolve(req.result.sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)));
      req.onerror = () => reject(req.error);
    });
  },

  /** All log entries, unsorted. Used to build the calendar's per-day summary. */
  async getAllLogEntries() {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'logEntries', 'readonly');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  // ---------------- templates ----------------

  async addTemplate(name, items) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'templates', 'readwrite');
      const req = store.add({ name, items, createdAt: new Date().toISOString() });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async allTemplates() {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'templates', 'readonly');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async deleteTemplate(id) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'templates', 'readwrite');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },

  // ---------------- weight entries ----------------

  /** One weight reading per day — logging again on the same day overwrites it. */
  async setWeightForDay(date, weightKg) {
    const db = await this.db();
    const key = dayKey(date);
    return new Promise((resolve, reject) => {
      const store = tx(db, 'weightEntries', 'readwrite');
      const idx = store.index('dayKey');
      const getReq = idx.get(key);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        const record = existing
          ? { ...existing, weightKg }
          : { dayKey: key, weightKg, loggedAt: new Date().toISOString() };
        const putReq = store.put(record);
        putReq.onsuccess = () => resolve(putReq.result);
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  },

  async getAllWeightEntries() {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'weightEntries', 'readonly');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result.sort((a, b) => a.dayKey.localeCompare(b.dayKey)));
      req.onerror = () => reject(req.error);
    });
  },

  async deleteWeightEntry(id) {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const store = tx(db, 'weightEntries', 'readwrite');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  },
};

window.Store = Store;
window.dayKey = dayKey;
