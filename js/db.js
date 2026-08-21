/**
 * Local storage layer. Two IndexedDB object stores:
 *  - customFoods: anything the user adds themselves
 *  - logEntries: each logged instance of eating something, on a given day/meal
 *
 * The AFCD reference list (1,588 foods) is NOT stored here — it's loaded
 * once from data/foods.json and kept in memory, since it's read-only and
 * small enough to filter directly in JS.
 */

const DB_NAME = 'calorie-tracker';
const DB_VERSION = 1;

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
};

window.Store = Store;
window.dayKey = dayKey;
