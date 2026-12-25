// LocalStorage persistence for recent projects and JSON backup/restore

const RECENT_KEY = 'bhumitra_recent_projects_v1';
const AUTOSAVE_KEY = 'bhumitra_autosave_v1';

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
    const list = loadRecentProjects().filter((p) => p.id !== project.id);
    list.unshift({
      id: project.id,
      name: project.name,
      savedAt: new Date().toISOString(),
      plotCount: project.plots.length,
      scaleDenom: project.scaleDenom,
      snapshot: serializeProject(project),
    });
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)));
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(serializeProject(project)));
  } catch {
    // Ignore storage quota errors
  }
}

export function deleteRecentProject(id) {
  try {
    const list = loadRecentProjects().filter((p) => p.id !== id);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    return list;
  } catch {
    return loadRecentProjects();
  }
}

export function estimateStorageLabel() {
  try {
    let bytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k);
      bytes += (k.length + (v ? v.length : 0)) * 2;
    }
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  } catch {
    return '0 KB';
  }
}

export function clearAutosave() {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // ignore
  }
}

export function serializeProject(state) {
  // Strip non-serializable canvas/image objects from sheets when saving JSON
  const sheets = (state.sheets || []).map((s) => ({
    id: s.id,
    name: s.name,
    kind: s.kind,
    metaNote: s.metaNote || '',
    width: s.width,
    height: s.height,
    offsetX: s.offsetX || 0,
    offsetY: s.offsetY || 0,
    lineColor: s.lineColor || '#000000',
    lineWidth: s.lineWidth || 1.8,
    fadeText: s.fadeText || 'off',
    mapOnly: Boolean(s.mapOnly),
    visible: s.visible !== false,
    layers: (s.layers || []).map((l) => ({
      id: l.id,
      name: l.name,
      color: l.color,
      visible: l.visible !== false,
      offsetX: l.offsetX || 0,
      offsetY: l.offsetY || 0,
      plots: l.plots || [],
    })),
    dataUrl: s.kind === 'image' ? s.dataUrl : undefined,
  }));

  return {
    version: 2,
    name: state.projectName || 'Untitled project',
    projectNotes: state.projectNotes || '',
    lang: state.lang || 'en',
    scaleDenom: state.scaleDenom,
    scaleConfirmed: Boolean(state.scaleConfirmed),
    units: state.units,
    maujaTargetSqFt: state.maujaTargetSqFt || null,
    boundaryLocked: Boolean(state.boundaryLocked),
    maujaBoundary: state.maujaBoundary || null,
    plots: state.plots || [],
    gcpPoints: state.gcpPoints || [],
    sheets,
  };
}

export function downloadJsonBackup(state) {
  const payload = serializeProject(state);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (state.projectName || 'bhumitra-project').replace(/[^a-z0-9-_]+/gi, '-');
  a.href = url;
  a.download = `${safeName}-backup.json`;
  a.click();
  URL.revokeObjectURL(url);
}
