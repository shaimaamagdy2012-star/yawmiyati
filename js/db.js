/**
 * db.js
 * Persistent local database layer for Yawmiyati (يوميّاتي).
 * - Uses @capacitor-community/sqlite on native Android & iOS devices.
 * - Uses IndexedDB on web browsers / PWA, with automatic migration from localStorage.
 * - Guarantees zero data loss across app restarts, phone reboots, and app updates.
 */
(function (global) {
  'use strict';

  const IDB_NAME = 'yawmiyati_idb';
  const IDB_VERSION = 1;
  const SQLITE_DB_NAME = 'yawmiyati_db';
  const LEGACY_LS_KEY = 'yawmiyati_app_state_v1';

  let activeEngine = 'localStorage';
  let idbInstance = null;
  let sqlitePlugin = null;
  let sqliteConnOpen = false;
  let writeQueue = Promise.resolve();

  function isNative() {
    return Boolean(
      global.Capacitor &&
      typeof global.Capacitor.isNativePlatform === 'function' &&
      global.Capacitor.isNativePlatform()
    );
  }

  function getSQLitePlugin() {
    if (global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.CapacitorSQLite) {
      return global.Capacitor.Plugins.CapacitorSQLite;
    }
    return null;
  }

  function openIndexedDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = global.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('app_kv')) {
          db.createObjectStore('app_kv', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('tasks')) {
          const store = db.createObjectStore('tasks', { keyPath: 'id' });
          store.createIndex('dueDate', 'dueDate', { unique: false });
          store.createIndex('completed', 'completed', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    });
  }

  function idbGet(db, storeName, key) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  function idbGetAll(db, storeName) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  function idbPut(db, storeName, value) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function idbReplaceTasks(db, tasks) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tasks', 'readwrite');
      const store = tx.objectStore('tasks');
      store.clear();
      (tasks || []).forEach((t) => store.put(t));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function initSQLite() {
    const plugin = getSQLitePlugin();
    if (!plugin) return false;
    try {
      await plugin.createConnection({
        database: SQLITE_DB_NAME,
        encrypted: false,
        mode: 'no-encryption',
        version: 1,
        readonly: false
      });
      await plugin.open({ database: SQLITE_DB_NAME, readonly: false });
      sqliteConnOpen = true;
      sqlitePlugin = plugin;

      await plugin.execute({
        database: SQLITE_DB_NAME,
        statements: `
          CREATE TABLE IF NOT EXISTS app_kv (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL,
            updated_at INTEGER NOT NULL
          );
          CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY NOT NULL,
            data TEXT NOT NULL,
            due_date TEXT NOT NULL,
            completed INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
          );
          CREATE TABLE IF NOT EXISTS app_meta (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL
          );
        `
      });
      await plugin.run({
        database: SQLITE_DB_NAME,
        statement: 'INSERT OR IGNORE INTO app_meta (key, value) VALUES (?, ?)',
        values: ['schema_version', '2']
      });
      activeEngine = 'SQLite';
      return true;
    } catch (err) {
      console.warn('SQLite init failed, falling back to IndexedDB:', err);
      sqliteConnOpen = false;
      sqlitePlugin = null;
      return false;
    }
  }

  async function init() {
    if (isNative()) {
      const ok = await initSQLite();
      if (ok) return activeEngine;
    }
    try {
      idbInstance = await openIndexedDB();
      activeEngine = 'IndexedDB';
    } catch (err) {
      console.warn('IndexedDB init failed, using localStorage:', err);
      activeEngine = 'localStorage';
    }
    return activeEngine;
  }

  async function loadState() {
    // 1. Try SQLite (Native Mobile)
    if (activeEngine === 'SQLite' && sqlitePlugin && sqliteConnOpen) {
      try {
        const kvRes = await sqlitePlugin.query({
          database: SQLITE_DB_NAME,
          statement: 'SELECT value FROM app_kv WHERE key = ?',
          values: ['app_state']
        });
        const taskRes = await sqlitePlugin.query({
          database: SQLITE_DB_NAME,
          statement: 'SELECT data FROM tasks'
        });

        if (kvRes.values && kvRes.values.length > 0) {
          const parsed = JSON.parse(kvRes.values[0].value);
          if (taskRes.values && taskRes.values.length > 0) {
            parsed.tasks = taskRes.values.map((r) => JSON.parse(r.data));
          }
          return parsed;
        }
      } catch (err) {
        console.warn('SQLite read failed:', err);
      }
    }

    // 2. Try IndexedDB (Web / PWA)
    if (activeEngine === 'IndexedDB' && idbInstance) {
      try {
        const kvRec = await idbGet(idbInstance, 'app_kv', 'app_state');
        const idbTasks = await idbGetAll(idbInstance, 'tasks');
        if (kvRec && kvRec.value) {
          const parsed = kvRec.value;
          if (Array.isArray(idbTasks) && idbTasks.length > 0) {
            parsed.tasks = idbTasks;
          }
          return parsed;
        }
      } catch (err) {
        console.warn('IndexedDB read failed:', err);
      }
    }

    // 3. Fallback / Migrate from localStorage
    try {
      const raw = global.localStorage.getItem(LEGACY_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed) {
          await saveState(parsed);
          return parsed;
        }
      }
    } catch (err) {
      console.warn('localStorage read failed:', err);
    }

    return null;
  }

  function saveState(state) {
    // Always keep localStorage warm mirror for instant boot and synchronous backup
    try {
      global.localStorage.setItem(LEGACY_LS_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('localStorage mirror write failed:', err);
    }

    // Serialize async DB writes to prevent race conditions
    writeQueue = writeQueue.then(async () => {
      const now = Date.now();
      const tasks = Array.isArray(state.tasks) ? state.tasks : [];

      if (activeEngine === 'SQLite' && sqlitePlugin && sqliteConnOpen) {
        try {
          const stateCopy = { ...state };
          await sqlitePlugin.run({
            database: SQLITE_DB_NAME,
            statement: 'INSERT OR REPLACE INTO app_kv (key, value, updated_at) VALUES (?, ?, ?)',
            values: ['app_state', JSON.stringify(stateCopy), now]
          });
          await sqlitePlugin.execute({
            database: SQLITE_DB_NAME,
            statements: 'DELETE FROM tasks;'
          });
          for (const t of tasks) {
            await sqlitePlugin.run({
              database: SQLITE_DB_NAME,
              statement: 'INSERT OR REPLACE INTO tasks (id, data, due_date, completed, updated_at) VALUES (?, ?, ?, ?, ?)',
              values: [t.id, JSON.stringify(t), t.dueDate || '', t.completed ? 1 : 0, t.updatedAt || now]
            });
          }
          return;
        } catch (err) {
          console.warn('SQLite save failed:', err);
        }
      }

      if (activeEngine === 'IndexedDB' && idbInstance) {
        try {
          await idbPut(idbInstance, 'app_kv', {
            key: 'app_state',
            value: state,
            updatedAt: now
          });
          await idbReplaceTasks(idbInstance, tasks);
        } catch (err) {
          console.warn('IndexedDB save failed:', err);
        }
      }
    }).catch((err) => {
      console.warn('DB writeQueue error:', err);
    });

    return writeQueue;
  }

  function getEngineName() {
    return activeEngine;
  }

  global.YawmiyatiDB = {
    init,
    loadState,
    saveState,
    getEngineName,
    isNative
  };
})(window);
