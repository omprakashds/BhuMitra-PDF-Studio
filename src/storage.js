// LocalStorage + IndexedDB persistence for full uploaded PDFs, active workspace, recent projects, and JSON backup/restore

const RECENT_KEY = 'bhumitra_recent_projects_v1';
const AUTOSAVE_KEY = 'bhumitra_autosave_v1';

const IDB_NAME = 'bhumitra_pdf_studio_db';
const IDB_VERSION = 1;
const STORE_WORKSPACE = 'workspace';
const STORE_FILES = 'files';

let dbPromise = null;

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDb() {
  if (!hasIndexedDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_WORKSPACE)) {
          db.createObjectStore(STORE_WORKSPACE);
        }
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          db.createObjectStore(STORE_FILES);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbPut(storeName, key, value) {
  return openDb().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  });
}

function idbGet(storeName, key) {
  return openDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

function idbDelete(storeName, key) {
  return openDb().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  });
}

function idbGetAllKeys(storeName) {
  return openDb().then((db) => {
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAllKeys();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  });
}

// Store raw uploaded PDF / image Blob in IndexedDB so even 40 MB PDFs reopen in new tabs
export async function saveStoredFile(fileId, blob, meta = {}) {
  if (!fileId || !blob) return false;
  return idbPut(STORE_FILES, fileId, {
    blob,
    name: meta.name || blob.name || 'document',
    type: meta.type || blob.type || '',
    savedAt: new Date().toISOString(),
  });
}

export async function loadStoredFile(fileId) {
  if (!fileId) return null;
  const rec = await idbGet(STORE_FILES, fileId);
  return rec && rec.blob ? rec : null;
}

export async function deleteStoredFile(fileId) {
  if (!fileId) return false;
  return idbDelete(STORE_FILES, fileId);
}

// Save active session (full sheets + layers + plots + view + options) to IndexedDB
export async function saveActiveWorkspace(state) {
  const payload = serializeProject(state, { full: true });
  return idbPut(STORE_WORKSPACE, 'active', payload);
}

export async function loadActiveWorkspace() {
  const fromIdb = await idbGet(STORE_WORKSPACE, 'active');
  if (fromIdb) return fromIdb;
  // Fallback: migrate lightweight localStorage autosave if IndexedDB is empty
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function clearActiveWorkspace() {
  clearAutosave();
  return idbDelete(STORE_WORKSPACE, 'active');
}

// Save full project snapshot in IndexedDB recent store (avoids 5 MB localStorage quota errors)
export async function saveRecentSnapshotIdb(projectId, snapshot) {
  if (!projectId || !snapshot) return false;
  return idbPut(STORE_WORKSPACE, `recent:${projectId}`, snapshot);
}

export async function loadRecentSnapshotIdb(projectId) {
  if (!projectId) return null;
  return idbGet(STORE_WORKSPACE, `recent:${projectId}`);
}

export async function deleteRecentSnapshotIdb(projectId) {
  if (!projectId) return false;
  return idbDelete(STORE_WORKSPACE, `recent:${projectId}`);
}

export async function garbageCollectUnusedFiles() {
  const keys = await idbGetAllKeys(STORE_FILES);
  if (!keys.length) return;
  const referenced = new Set();

  const collectFromSnap = (snap) => {
    for (const s of snap?.sheets || []) {
      if (s.fileId) referenced.add(s.fileId);
    }
  };

  collectFromSnap(await idbGet(STORE_WORKSPACE, 'active'));
  for (const r of loadRecentProjects()) {
    collectFromSnap(r.snapshot);
    const full = await idbGet(STORE_WORKSPACE, `recent:${r.id}`);
    collectFromSnap(full);
  }
  for (const k of keys) {
    if (!referenced.has(k)) await idbDelete(STORE_FILES, k);
  }
}

export function loadRecentProjects() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentProject(project) {
  try {
    const id = project.projectId || project.id || `proj-${Date.now()}`;
    const name = project.projectName || project.name || 'Untitled project';
    const fullSnap = serializeProject(project, { full: true });
    // Mirror full snapshot to IndexedDB so even large PDFs reopen cleanly from Recent Projects
    void saveRecentSnapshotIdb(id, fullSnap);

    // Keep compact metadata + snapshot in localStorage (safe within 5 MB quota)
    const compactSnap = serializeProject(project, { full: false });
    const thumbnail = typeof project.projectThumbnail === 'string'
      ? project.projectThumbnail
      : typeof project.thumbnail === 'string'
        ? project.thumbnail
        : '';
    const list = loadRecentProjects().filter((p) => p.id && p.id !== id);
    list.unshift({
      id,
      name,
      savedAt: new Date().toISOString(),
      plotCount: (project.plots || []).length,
      scaleDenom: project.scaleDenom,
      thumbnail,
      hasIdbFull: true,
      snapshot: compactSnap,
    });
    const trimmed = list.slice(0, 10);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(trimmed));
    } catch {
      // If localStorage is tight, store metadata-only list (full snapshots live in IndexedDB)
      const metaOnly = trimmed.map((item) => ({
        id: item.id,
        name: item.name,
        savedAt: item.savedAt,
        plotCount: item.plotCount,
        scaleDenom: item.scaleDenom,
        thumbnail: item.thumbnail || '',
        hasIdbFull: true,
      }));
      localStorage.setItem(RECENT_KEY, JSON.stringify(metaOnly));
    }
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(compactSnap));
    } catch {
      // Large projects live in IndexedDB
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function deleteRecentProject(id) {
  void deleteRecentSnapshotIdb(id);
  try {
    const list = loadRecentProjects().filter((p) => p.id !== id);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    void garbageCollectUnusedFiles();
    return list;
  } catch {
    return loadRecentProjects();
  }
}

export function formatBytesLabel(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateLocalStorageBytes() {
  try {
    let bytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k);
      bytes += (k.length + (v ? v.length : 0)) * 2;
    }
    return bytes;
  } catch {
    return 0;
  }
}

export function estimateStorageLabel() {
  return formatBytesLabel(estimateLocalStorageBytes());
}

export function formatStorageUsageSummary({ usage = 0, quota = 0 } = {}) {
  const usedLabel = formatBytesLabel(usage);
  if (Number.isFinite(quota) && quota > 0) {
    const pct = Math.max(0, Math.min(100, (usage / quota) * 100));
    const pctStr = pct > 0 && pct < 0.1 ? '<0.1%' : `${pct.toFixed(1)}%`;
    return {
      usage,
      quota,
      pct,
      label: `Storage: ${usedLabel} / ${formatBytesLabel(quota)} (${pctStr})`,
    };
  }
  return {
    usage,
    quota: 0,
    pct: 0,
    label: `Storage: ${usedLabel} saved locally`,
  };
}

export async function estimateStorageDetails() {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      if (est && Number.isFinite(est.usage)) {
        return formatStorageUsageSummary({ usage: est.usage, quota: est.quota || 0 });
      }
    }
  } catch {
    // Fallback below
  }
  return formatStorageUsageSummary({ usage: estimateLocalStorageBytes(), quota: 0 });
}

export async function estimateTotalStorageLabel() {
  const details = await estimateStorageDetails();
  return formatBytesLabel(details.usage);
}

export function clearAutosave() {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore
  }
}

export function serializeProject(state, opts = {}) {
  const full = opts.full !== false;
  // Strip non-serializable canvas/image DOM objects while preserving PDF fileId & full vector layer state
  const sheets = (state.sheets || []).map((s) => {
    const base = {
      id: s.id,
      name: s.name,
      kind: s.kind,
      fileId: s.fileId || undefined,
      metaNote: s.metaNote || '',
      sheetMeta: s.sheetMeta || undefined,
      pdfWidthPt: s.pdfWidthPt || undefined,
      pdfHeightPt: s.pdfHeightPt || undefined,
      scaleFactor: s.scaleFactor || undefined,
      pageCount: s.pageCount || undefined,
      width: s.width,
      height: s.height,
      offsetX: s.offsetX || 0,
      offsetY: s.offsetY || 0,
      lineColor: s.lineColor || '#000000',
      lineWidth: s.lineWidth || 1.8,
      fadeText: s.fadeText || 'off',
      mapOnly: Boolean(s.mapOnly),
      visible: s.visible !== false,
      customTexts: s.customTexts || [],
      layers: (s.layers || []).map((l) => ({
        id: l.id,
        name: l.name,
        color: l.color,
        originalColor: l.originalColor || l.color,
        visible: l.visible !== false,
        locked: Boolean(l.locked),
        print: l.print !== false,
        opacity: l.opacity ?? 1,
        lineMm: l.lineMm ?? null,
        useInkOverride: Boolean(l.useInkOverride),
        offsetX: l.offsetX || 0,
        offsetY: l.offsetY || 0,
        isVectorExtracted: Boolean(l.isVectorExtracted),
        plots: full
          ? l.plots || []
          : (l.plots || []).length <= 120
            ? l.plots || []
            : [],
      })),
    };
    if (full) {
      base.detectedLabels = s.detectedLabels || [];
      if (s.kind === 'image' || (s.kind === 'canvas' && !s.fileId)) {
        base.dataUrl = s.dataUrl;
      }
    } else if (s.kind === 'image' && s.dataUrl && s.dataUrl.length < 400000) {
      base.dataUrl = s.dataUrl;
    }
    return base;
  });

  return {
    version: 3,
    id: state.projectId || state.id || `proj-${Date.now()}`,
    name: state.projectName || state.name || 'Untitled project',
    projectNotes: state.projectNotes || '',
    thumbnail: state.projectThumbnail || state.thumbnail || '',
    lang: state.lang || 'en',
    savedAt: new Date().toISOString(),
    scaleDenom: state.scaleDenom,
    scaleConfirmed: Boolean(state.scaleConfirmed),
    scaleBannerDismissed: Boolean(state.scaleBannerDismissed),
    layerFilter: state.layerFilter || 'all',
    selectedPlotId: state.selectedPlotId || null,
    view: state.view
      ? {
          zoom: state.view.zoom,
          x: state.view.x,
          y: state.view.y,
          rotation: state.view.rotation || 0,
        }
      : undefined,
    options: state.options ? { ...state.options } : undefined,
    units: state.units,
    maujaTargetSqFt: state.maujaTargetSqFt || null,
    boundaryLocked: Boolean(state.boundaryLocked),
    maujaBoundary: state.maujaBoundary || null,
    plots: state.plots || [],
    reconciliationNotes: state.reconciliationNotes || {},
    sheets,
  };
}

export function downloadJsonBackup(state) {
  const payload = serializeProject(state, { full: true });
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (state.projectName || 'bhumitra-project').replace(/[^a-z0-9-_]+/gi, '-');
  a.href = url;
  a.download = `${safeName}-backup.json`;
  a.click();
  URL.revokeObjectURL(url);
}
