window.WebToAppStorage = (() => {
  const DB_NAME = 'webtoapp_studio_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'projects';
  const LS_KEY = 'webtoapp_projects_fallback_v1';
  const ACTIVE_KEY = 'webtoapp_active_project_id_v1';

  let db = null;

  function openDb() {
    return new Promise((resolve) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const database = e.target.result;
          if (!database.objectStoreNames.contains(STORE_NAME)) {
            database.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  function readLocalFallback() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function writeLocalFallback(projects) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(projects));
    } catch (_) {}
  }

  async function init() {
    db = await openDb();
  }

  async function getAllProjects() {
    if (!db) {
      return readLocalFallback().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const items = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          resolve(items);
        };
        req.onerror = () => resolve(readLocalFallback());
      } catch (_) {
        resolve(readLocalFallback());
      }
    });
  }

  async function saveProject(project) {
    const copy = JSON.parse(JSON.stringify(project));
    copy.updatedAt = Date.now();

    const list = readLocalFallback().filter((p) => p.id !== copy.id);
    list.unshift(copy);
    writeLocalFallback(list);

    if (!db) return copy;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(copy);
        tx.oncomplete = () => resolve(copy);
        tx.onerror = () => resolve(copy);
      } catch (_) {
        resolve(copy);
      }
    });
  }

  async function deleteProject(id) {
    const list = readLocalFallback().filter((p) => p.id !== id);
    writeLocalFallback(list);

    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  function getActiveProjectId() {
    try {
      return localStorage.getItem(ACTIVE_KEY);
    } catch (_) {
      return null;
    }
  }

  function setActiveProjectId(id) {
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch (_) {}
  }

  return {
    init,
    getAllProjects,
    saveProject,
    deleteProject,
    getActiveProjectId,
    setActiveProjectId
  };
})();
