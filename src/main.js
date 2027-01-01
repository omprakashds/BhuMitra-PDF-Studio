// BhuMitra PDF Studio — Main application controller & interactive canvas engine
// Includes Setup (Scale presets/Known area, Notes)
// and Worked Plots (Area / Plots / Survey 3-tab panel, layer grouping, merge, overlap, division preview, geometry checks)

import { t } from './i18n.js';
import {
  LAND_CLASSES,
  FEATURE_CLASSES,
  LAND_CLASS_COLORS,
  FEATURE_CLASS_COLORS,
  plotColors,
  usesClassificationColor,
} from './classification.js';
import {
  LENGTH_UNITS,
  AREA_UNITS,
  KATHA_PRESETS,
  CALCULATOR_SHAPES,
  areaToSqFt,
  sqFtToArea,
  formatArea,
  formatAreaNumber,
  formatLength,
  formatCompoundBKD,
  formatFeetInches,
  lengthShortLabel,
  areaUnitLabel,
  calculateShape,
} from './units.js';
import {
  dist,
  polygonAreaPx,
  polygonPerimeterPx,
  polygonCentroid,
  polygonBounds,
  pointInPolygon,
  splitPolygonByLine,
  splitPolygonByRatio,
  splitPolygonIntoN,
  splitPolygonByWeights,
  intersectPolygonComponents,
  mergePolygonsHull,
  cornerAnglesDeg,
  triangulationAreaPx,
  normalizeDigits,
  incrementLabelText,
  cornerName,
  findNearestVertex,
  findNearestMidpoint,
  findNearestEdgeSnap,
  applyAngleConstraint,
  findNearestMidpointHandle,
  insertPolygonVertexAt,
  findSharedVertexMatches,
  findOriginalSheetLabels,
  PX_PER_CM,
  feetPerPixelFromScale,
  feetPerCmFromScale,
} from './geometry.js';
import {
  WELCOME_PLOTS,
  createA0ExampleSheet,
  LINE_COLOR_SWATCHES,
} from './sampleData.js';
import {
  loadRecentProjects,
  saveRecentProject,
  deleteRecentProject,
  estimateStorageLabel,
  estimateStorageDetails,
  estimateTotalStorageLabel,
  clearActiveWorkspace,
  saveActiveWorkspace,
  loadActiveWorkspace,
  saveStoredFile,
  loadStoredFile,
  loadRecentSnapshotIdb,
  garbageCollectUnusedFiles,
  downloadJsonBackup,
  formatBytesLabel,
  listSavedMapSheets,
  saveMapSheetOffline,
  renameSavedMapSheet,
  deleteSavedMapSheet,
  loadSavedMapSheetRecord,
  computeBlobFingerprint,
  findDuplicateSavedSheet,
  buildSavedSheetIdentityKey,
} from './storage.js';
import { loadFileAsSheet, createBlankSheet } from './pdfLoader.js';
import {
  exportVectorPdf,
  exportMapPng,
  exportPlotCardPng,
  exportCsvExcel,
  openPrintableReport,
} from './exports.js';
import { initStudioModals } from './studioModals.js';

const PLOT_COLORS = ['#007a63', '#d95b37', '#2563eb', '#7c3aed', '#d97706', '#0d9488', '#be185d'];

const SCALE_NOTES = {
  3960: '16 inches = 1 mile — village sheets',
  1980: '32 inches = 1 mile — enlarged cadastral',
  990: '64 inches = 1 mile — dense settlement',
  1000: 'Metric: 1 cm = 10 m',
  4000: 'Metric: 1 cm = 40 m',
  600: 'Large-scale urban survey',
};

function loadClassificationToolsPreference() {
  try { return localStorage.getItem('bhumitra.classification-tools') === 'true'; }
  catch { return false; }
}

const state = {
  lang: 'en',
  classificationToolsEnabled: loadClassificationToolsPreference(),
  projectId: `proj-${Date.now()}`,
  projectName: '',
  projectNotes: '',
  mapLoaded: false,
  sheets: [],
  plots: [], // { id, name, pts: [{x,y}], color, locked, layer, notes }
  selectedPlotId: null,
  checkedPlotIds: [], // multi-select for batch merge / overlap / blank page
  selectedVertexIdx: null,
  highlightedPlotName: null,
  overlapPoly: null, // highlighted intersection polygon
  overlapLabel: '',
  divisionPreview: null, // array of preview piece polygons
  alignPreview: null, // transformed Blue preview polygons for Align Blue -> Red
  alignAnchors: { b1: null, b2: null, r1: null, r2: null },
  alignPickKey: null, // 'b1' | 'b2' | 'r1' | 'r2' | null
  reconciliationNotes: {}, // { [rsName]: { decision, note, include } }
  resultTab: 'plots', // 'area' | 'plots' | 'survey'
  mobileView: 'map', // 'setup' | 'map' | 'plots' (<= 900px)
  tool: 'pan', // pan | moveSheet | draw | autodetect | measure | batwara
  drawPts: [],
  measurePts: [],
  batwaraPts: [],
  maujaBoundaryMode: false,
  maujaBoundary: null,
  boundaryLocked: false,
  maujaTargetSqFt: null,
  scaleDenom: 3960,
  scaleConfirmed: false,
  scaleBannerDismissed: false,
  layerFilter: 'all',
  view: { x: 0, y: 0, zoom: 1, rotation: 0 },
  options: {
    labels: true,
    sideLengths: true,
    cornerNames: 'fade',
    zoomSpeed: 1.0,
    snap: 'off',
    cadSnap: 'off',
    ortho: false,
    pointerColor: '#d95b37',
    magnifier: false,
    lockCorners: false,
    sharedBoundary: true,
    pickFilter: 'both',
    autoAlign: false,
    overview: false,
  },
  lastSnap: null,
  activeSharedVertices: [],
  verifiedLabelHits: [],
  units: {
    lengthUnit: 'ft',
    areaUnit: 'decimal',
    presetId: 'laggi_6_5',
    sqftPerKatha: 1901.25,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    ftPerLattha: 5.5,
    laggiHath: 6.5,
  },
  recentProjects: loadRecentProjects(),
  savedSheets: [],
  savedSheetsWarn: '',
  pendingSaveDuplicateId: null,
  undoStack: [],
  redoStack: [],
  pointerWorld: null,
  pointerScreen: null,
  isSpaceDown: false,
  lastActionAt: Date.now(),
};

const $ = (id) => document.getElementById(id);

const canvas = $('mapCanvas');
const ctx = canvas.getContext('2d');
const overviewCanvas = $('overviewCanvas');
const overviewCtx = overviewCanvas.getContext('2d');
const loupeCanvas = $('loupeCanvas');
const loupeCtx = loupeCanvas.getContext('2d');
const mapStage = $('mapStage');

let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

function setStatus(msg) {
  $('statusMessage').textContent = msg;
}

function pushUndo() {
  state.undoStack.push(
    JSON.stringify({
      plots: state.plots,
      selectedPlotId: state.selectedPlotId,
      checkedPlotIds: state.checkedPlotIds,
      maujaBoundary: state.maujaBoundary,
      scaleDenom: state.scaleDenom,
      scaleConfirmed: state.scaleConfirmed,
    }),
  );
  if (state.undoStack.length > 40) state.undoStack.shift();
  state.redoStack = [];
  updateHistoryButtons();
}

function undo() {
  if (!state.undoStack.length) return;
  state.redoStack.push(
    JSON.stringify({
      plots: state.plots,
      selectedPlotId: state.selectedPlotId,
      checkedPlotIds: state.checkedPlotIds,
      maujaBoundary: state.maujaBoundary,
      scaleDenom: state.scaleDenom,
      scaleConfirmed: state.scaleConfirmed,
    }),
  );
  const snap = JSON.parse(state.undoStack.pop());
  Object.assign(state, snap);
  state.divisionPreview = null;
  persistProject();
  renderAll();
}

function redo() {
  if (!state.redoStack.length) return;
  state.undoStack.push(
    JSON.stringify({
      plots: state.plots,
      selectedPlotId: state.selectedPlotId,
      checkedPlotIds: state.checkedPlotIds,
      maujaBoundary: state.maujaBoundary,
      scaleDenom: state.scaleDenom,
      scaleConfirmed: state.scaleConfirmed,
    }),
  );
  const snap = JSON.parse(state.redoStack.pop());
  Object.assign(state, snap);
  state.divisionPreview = null;
  persistProject();
  renderAll();
}

let idbSaveTimer = null;

function captureMapThumbnail() {
  try {
    if (!canvas || !canvas.width || !canvas.height) return '';
    const tw = 112;
    const th = 76;
    const off = document.createElement('canvas');
    off.width = tw;
    off.height = th;
    const octx = off.getContext('2d');
    if (!octx) return '';
    octx.fillStyle = '#ece7db';
    octx.fillRect(0, 0, tw, th);
    const scale = Math.max(tw / canvas.width, th / canvas.height);
    const dw = canvas.width * scale;
    const dh = canvas.height * scale;
    octx.drawImage(canvas, (tw - dw) / 2, (th - dh) / 2, dw, dh);
    return off.toDataURL('image/jpeg', 0.6);
  } catch {
    return '';
  }
}

function flushPersist() {
  if (idbSaveTimer) {
    clearTimeout(idbSaveTimer);
    idbSaveTimer = null;
  }
  if (!state.mapLoaded) return;
  const thumb = captureMapThumbnail();
  if (thumb) state.projectThumbnail = thumb;
  saveRecentProject(state);
  void saveActiveWorkspace(state);
  state.recentProjects = loadRecentProjects();
  $('savedBadge').hidden = false;
  renderRecentProjects();
}

function persistProject(immediate = false) {
  if (!state.mapLoaded) return;
  if (immediate) {
    flushPersist();
    return;
  }
  $('savedBadge').hidden = false;
  if (idbSaveTimer) clearTimeout(idbSaveTimer);
  idbSaveTimer = setTimeout(() => {
    idbSaveTimer = null;
    flushPersist();
  }, 160);
}

// ---------- Coordinate transforms ----------
function getCanvasSize() {
  const rect = mapStage.getBoundingClientRect();
  return { w: Math.max(100, rect.width), h: Math.max(100, rect.height) };
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 16;

let rafDrawId = null;
function requestRender() {
  if (rafDrawId != null) return;
  rafDrawId = requestAnimationFrame(() => {
    rafDrawId = null;
    drawCanvas();
  });
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const { w, h } = getCanvasSize();
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCanvas();
}

function screenToWorld(sx, sy) {
  const { w, h } = getCanvasSize();
  const cx = w / 2 + state.view.x;
  const cy = h / 2 + state.view.y;
  const dx = (sx - cx) / state.view.zoom;
  const dy = (sy - cy) / state.view.zoom;
  const rad = (-state.view.rotation * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const b = getPrimaryBounds();
  return {
    x: dx * cos - dy * sin + (b.w / 2 + b.minX),
    y: dx * sin + dy * cos + (b.h / 2 + b.minY),
  };
}

function getViewportWorldBounds(padPx = 20) {
  const { w, h } = getCanvasSize();
  const corners = [
    screenToWorld(-padPx, -padPx),
    screenToWorld(w + padPx, -padPx),
    screenToWorld(w + padPx, h + padPx),
    screenToWorld(-padPx, h + padPx),
  ];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  return { minX, minY, maxX, maxY };
}

function zoomAtScreenPoint(sx, sy, targetZoom, panDx = 0, panDy = 0) {
  const nextZ = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom));
  const { w, h } = getCanvasSize();
  const b = getPrimaryBounds();
  const worldPt = screenToWorld(sx, sy);

  state.view.zoom = nextZ;
  const rad = (state.view.rotation * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const rx = worldPt.x - (b.w / 2 + b.minX);
  const ry = worldPt.y - (b.h / 2 + b.minY);
  const screenOffX = (rx * cos - ry * sin) * nextZ;
  const screenOffY = (rx * sin + ry * cos) * nextZ;

  state.view.x = sx + panDx - w / 2 - screenOffX;
  state.view.y = sy + panDy - h / 2 - screenOffY;
  syncZoomControls();
  requestRender();
}

function getPrimaryBounds() {
  if (!state.mapLoaded || !state.sheets.length) {
    return { minX: 0, minY: 0, w: 840, h: 580 };
  }
  let maxW = 0, maxH = 0;
  for (const s of state.sheets) {
    maxW = Math.max(maxW, (s.offsetX || 0) + s.width);
    maxH = Math.max(maxH, (s.offsetY || 0) + s.height);
  }
  return { minX: 0, minY: 0, w: Math.max(200, maxW), h: Math.max(200, maxH) };
}

function fitWholeMap() {
  const { w, h } = getCanvasSize();
  const b = getPrimaryBounds();
  const pad = Math.min(48, Math.min(w, h) * 0.08);
  const z = Math.min((w - pad) / b.w, (h - pad) / b.h);
  state.view.zoom = Math.max(MIN_ZOOM, Math.min(2.5, z));
  state.view.x = 0;
  state.view.y = 0;
  state.view.rotation = 0;
  syncZoomControls();
  drawCanvas();
}

function focusOnPolygon(pts) {
  if (!pts || !pts.length) return;
  const pb = polygonBounds(pts);
  const { w, h } = getCanvasSize();
  const b = getPrimaryBounds();
  const targetZ = Math.min(12, Math.max(MIN_ZOOM, Math.min((w * 0.58) / Math.max(16, pb.w), (h * 0.58) / Math.max(16, pb.h))));
  state.view.zoom = targetZ;
  state.view.rotation = 0;
  const cx = pb.minX + pb.w / 2;
  const cy = pb.minY + pb.h / 2;
  state.view.x = -(cx - (b.minX + b.w / 2)) * targetZ;
  state.view.y = -(cy - (b.minY + b.h / 2)) * targetZ;
  syncZoomControls();
  drawCanvas();
}

function getAllVectorPlots(ignoreFilter = false) {
  const out = [];
  for (const sheet of state.sheets) {
    if (!sheet.visible) continue;
    for (const layer of sheet.layers || []) {
      if (!ignoreFilter && !layer.visible) continue;
      if (!ignoreFilter && state.layerFilter !== 'all' && state.layerFilter !== layer.id) continue;
      const ox = (sheet.offsetX || 0) + (layer.offsetX || 0);
      const oy = (sheet.offsetY || 0) + (layer.offsetY || 0);
      for (const lp of layer.plots || []) {
        const pts = lp.pts.map((p) => ({ x: p.x + ox, y: p.y + oy }));
        const areaPx = lp.areaPx != null ? lp.areaPx : polygonAreaPx(lp.pts);
        out.push({
          layerId: layer.id,
          layerName: layer.name,
          color: layer.color,
          name: lp.name,
          pts,
          bbox: lp.bbox
            ? { minX: lp.bbox.minX + ox, minY: lp.bbox.minY + oy, maxX: lp.bbox.maxX + ox, maxY: lp.bbox.maxY + oy, w: lp.bbox.w, h: lp.bbox.h }
            : polygonBounds(pts),
          areaPx,
          unlabeled: Boolean(lp.unlabeled),
          ref: lp,
        });
      }
    }
  }
  return out;
}

function getActiveAnchor() {
  if ((state.tool === 'draw' || state.maujaBoundaryMode) && state.drawPts.length) {
    return state.drawPts[state.drawPts.length - 1];
  }
  if (state.tool === 'measure' && state.measurePts.length) {
    return state.measurePts[state.measurePts.length - 1];
  }
  if (state.tool === 'batwara' && state.batwaraPts.length) {
    return state.batwaraPts[state.batwaraPts.length - 1];
  }
  return null;
}

function maybeSnap(pt, anchor = null) {
  const edgeMode = state.options.snap || 'off';
  const cadSnap = state.options.cadSnap || 'off';
  const ortho = Boolean(state.options.ortho);
  if (edgeMode === 'off' && cadSnap === 'off' && !ortho) {
    state.lastSnap = null;
    return pt;
  }

  let out = pt;
  let marker = null;
  const activeAnchor = anchor || getActiveAnchor();
  const thresh = 18 / Math.max(0.4, state.view.zoom);
  const polys = state.plots.map((p) => p.pts).concat(getAllVectorPlots().map((v) => v.pts));

  // 1) Object snaps: endpoint / midpoint / end+mid
  if (cadSnap === 'end' || cadSnap === 'endmid') {
    const endHit = findNearestVertex(out, polys, thresh);
    if (endHit) {
      out = endHit;
      marker = { kind: 'end', pt: endHit, label: 'Endpoint' };
    }
  }
  if ((cadSnap === 'mid' || (cadSnap === 'endmid' && !marker)) && polys.length) {
    const midHit = findNearestMidpoint(out, polys, thresh);
    if (midHit) {
      out = midHit;
      marker = { kind: 'mid', pt: midHit, label: 'Midpoint' };
    }
  }

  // 2) Edge snap (center / inside / outside) when no vertex/midpoint locked
  if (!marker && edgeMode !== 'off' && polys.length) {
    const offsetPx = 2 / Math.max(0.5, state.view.zoom);
    const edgeHit = findNearestEdgeSnap(out, polys, thresh, edgeMode, offsetPx);
    if (edgeHit) {
      out = edgeHit;
      marker = { kind: 'edge', pt: edgeHit, label: edgeMode === 'inside' ? 'Inside edge' : edgeMode === 'outside' ? 'Outside edge' : 'Line centre' };
    }
  }

  // 3) Angle constraint (Ortho 90° or Polar 30°/45°) relative to active anchor when not object-snapped
  if (!marker && activeAnchor) {
    const stepDeg = ortho ? 90 : cadSnap === 'polar30' ? 30 : cadSnap === 'polar45' ? 45 : 0;
    if (stepDeg) {
      out = applyAngleConstraint(out, activeAnchor, stepDeg);
      marker = { kind: 'angle', pt: out, anchor: activeAnchor, label: ortho ? 'Ortho 90°' : `Polar ${stepDeg}°` };
    }
  }

  state.lastSnap = marker;
  return out;
}

function getRedReferencePolys() {
  const polys = [];
  for (const sheet of state.sheets || []) {
    const sx = sheet.offsetX || 0;
    const sy = sheet.offsetY || 0;
    for (const l of sheet.layers || []) {
      if (l.visible === false) continue;
      const n = `${l.id || ''} ${l.name || ''}`.toLowerCase();
      const c = (l.originalColor || l.color || '').toLowerCase();
      const isRed = /cs_merge|\brs\b|red/.test(n) || /^#(d|e|f)[0-9a-f]0/.test(c) || c === '#ff0000' || c === '#dc2626';
      if (!isRed) continue;
      for (const lp of l.plots || []) {
        if (lp.pts && lp.pts.length >= 2) {
          polys.push(lp.pts.map((p) => ({ x: p.x + sx, y: p.y + sy })));
        }
      }
    }
  }
  return polys;
}

function snapToRedBoundary(pt, maxDistPx = 28) {
  const redPolys = getRedReferencePolys();
  if (!redPolys.length) return null;
  const vHit = findNearestVertex(pt, redPolys, maxDistPx * 1.15);
  if (vHit) return { pt: vHit, kind: 'end' };
  const eHit = findNearestEdgeSnap(pt, redPolys, maxDistPx, 'center', 0);
  if (eHit) return { pt: eHit, kind: 'edge' };
  return null;
}

// ---------- Canvas Rendering ----------
function drawCanvas() {
  const { w, h } = getCanvasSize();
  ctx.save();
  ctx.fillStyle = '#ece7db';
  ctx.fillRect(0, 0, w, h);

  const b = getPrimaryBounds();
  ctx.translate(w / 2 + state.view.x, h / 2 + state.view.y);
  ctx.rotate((state.view.rotation * Math.PI) / 180);
  ctx.scale(state.view.zoom, state.view.zoom);
  ctx.translate(-(b.minX + b.w / 2), -(b.minY + b.h / 2));

  if (!state.mapLoaded) {
    drawWelcomeSample();
  } else {
    drawLoadedSheets();
  }

  // Draw Mauja boundary
  if (state.maujaBoundary && state.maujaBoundary.length >= 3) {
    ctx.save();
    ctx.beginPath();
    state.maujaBoundary.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 2.6 / state.view.zoom;
    ctx.setLineDash([8 / state.view.zoom, 5 / state.view.zoom]);
    ctx.stroke();
    ctx.fillStyle = 'rgba(124, 58, 237, 0.06)';
    ctx.fill();
    ctx.restore();
  }

  // Draw Worked Plots
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  for (const p of state.plots) {
    drawPolygonPlot(p, p.id === state.selectedPlotId, ftPerPx);
  }

  // Draw overlap intersection highlight (Naapi Check overlap)
  if (state.overlapPoly && state.overlapPoly.length) {
    ctx.save();
    for (const component of state.overlapPoly) {
      if (component.length < 3) continue;
      ctx.beginPath();
      component.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.32)';
      ctx.fill();
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 2.5 / state.view.zoom;
      ctx.stroke();
    }
    const largest = state.overlapPoly.reduce((best, piece) =>
      polygonAreaPx(piece) > polygonAreaPx(best) ? piece : best, []);
    const c = polygonCentroid(largest);
    if (state.overlapLabel) {
      drawTag(c.x, c.y, state.overlapLabel, '#b91c1c', '#ffffff');
    }
    ctx.restore();
  }

  // Draw Batwara division preview pieces (Naapi Survey tab)
  if (state.divisionPreview && state.divisionPreview.length >= 2) {
    state.divisionPreview.forEach((pts, idx) => {
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(0, 122, 99, 0.18)' : 'rgba(217, 91, 55, 0.18)';
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.setLineDash([7 / state.view.zoom, 4 / state.view.zoom]);
      ctx.lineWidth = 2 / state.view.zoom;
      ctx.stroke();
      const c = polygonCentroid(pts);
      const sqft = polygonAreaPx(pts) * ftPerPx * ftPerPx;
      drawTag(c.x, c.y, `Piece ${idx + 1}: ${formatArea(sqft, state.units.areaUnit, state.units, state.lang)}`, '#27265c', '#ffffff');
      ctx.restore();
    });
  }

  // Active Draw preview
  if ((state.tool === 'draw' || state.maujaBoundaryMode) && state.drawPts.length > 0) {
    ctx.save();
    ctx.beginPath();
    state.drawPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    if (state.pointerWorld) ctx.lineTo(state.pointerWorld.x, state.pointerWorld.y);
    ctx.strokeStyle = state.maujaBoundaryMode ? '#7c3aed' : state.options.pointerColor;
    ctx.lineWidth = 2.2 / state.view.zoom;
    ctx.stroke();

    state.drawPts.forEach((pt, i) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (i === 0 ? 5.5 : 4) / state.view.zoom, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#007a63' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.6 / state.view.zoom;
      ctx.strokeStyle = state.options.pointerColor;
      ctx.stroke();
    });
    ctx.restore();
  }

  // Active Measure polyline
  if (state.tool === 'measure' && state.measurePts.length > 0) {
    ctx.save();
    ctx.beginPath();
    state.measurePts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    if (state.pointerWorld) ctx.lineTo(state.pointerWorld.x, state.pointerWorld.y);
    ctx.strokeStyle = '#d95b37';
    ctx.lineWidth = 2 / state.view.zoom;
    ctx.setLineDash([6 / state.view.zoom, 4 / state.view.zoom]);
    ctx.stroke();
    ctx.setLineDash([]);

    let totalFt = 0;
    for (let i = 0; i < state.measurePts.length; i++) {
      const pt = state.measurePts[i];
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4 / state.view.zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#d95b37';
      ctx.fill();
      if (i > 0) {
        const segFt = dist(state.measurePts[i - 1], pt) * ftPerPx;
        totalFt += segFt;
        const mid = { x: (state.measurePts[i - 1].x + pt.x) / 2, y: (state.measurePts[i - 1].y + pt.y) / 2 };
        drawTag(mid.x, mid.y, formatLength(segFt, state.units.lengthUnit, state.units, state.lang), '#27265c', '#ffffff');
      }
    }
    if (state.measurePts.length >= 2) {
      const last = state.measurePts[state.measurePts.length - 1];
      drawTag(last.x, last.y - 20 / state.view.zoom, `Σ ${formatLength(totalFt, state.units.lengthUnit, state.units, state.lang)}`, '#d95b37', '#ffffff');
    }
    ctx.restore();
  }

  // Active Batwara cut line
  if (state.tool === 'batwara' && state.batwaraPts.length > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(state.batwaraPts[0].x, state.batwaraPts[0].y);
    const end = state.batwaraPts[1] || state.pointerWorld;
    if (end) ctx.lineTo(end.x, end.y);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.4 / state.view.zoom;
    ctx.setLineDash([7 / state.view.zoom, 4 / state.view.zoom]);
    ctx.stroke();
    ctx.restore();
  }

  // Align Blue -> Red endpoint-pair preview & anchor pins
  if (state.alignPreview && state.alignPreview.length) {
    ctx.save();
    ctx.strokeStyle = '#059669';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.lineWidth = 2.2 / state.view.zoom;
    ctx.setLineDash([7 / state.view.zoom, 4 / state.view.zoom]);
    for (const ap of state.alignPreview) {
      if (!ap.pts || ap.pts.length < 3) continue;
      ctx.beginPath();
      ap.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  const aa = state.alignAnchors || {};
  [['b1', 'B1', '#2563eb'], ['b2', 'B2', '#2563eb'], ['r1', 'R1', '#dc2626'], ['r2', 'R2', '#dc2626']].forEach(([k, lbl, col]) => {
    const pt = aa[k];
    if (!pt) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 6 / state.view.zoom, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 2 / state.view.zoom;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    drawTag(pt.x, pt.y - 16 / state.view.zoom, lbl, col, '#ffffff');
    ctx.restore();
  });

  // Live CAD snap reticle / angle guide
  if (state.lastSnap && state.lastSnap.pt) {
    const sn = state.lastSnap;
    const z = state.view.zoom;
    const r = 6 / z;
    ctx.save();
    ctx.strokeStyle = sn.kind === 'angle' ? '#0f766e' : '#f59e0b';
    ctx.lineWidth = 2 / z;
    if (sn.kind === 'angle' && sn.anchor) {
      ctx.setLineDash([4 / z, 4 / z]);
      ctx.beginPath();
      ctx.moveTo(sn.anchor.x, sn.anchor.y);
      ctx.lineTo(sn.pt.x, sn.pt.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    if (sn.kind === 'end') {
      ctx.rect(sn.pt.x - r, sn.pt.y - r, r * 2, r * 2);
    } else if (sn.kind === 'mid') {
      ctx.moveTo(sn.pt.x, sn.pt.y - r * 1.1);
      ctx.lineTo(sn.pt.x + r * 1.1, sn.pt.y + r * 0.9);
      ctx.lineTo(sn.pt.x - r * 1.1, sn.pt.y + r * 0.9);
      ctx.closePath();
    } else if (sn.kind === 'edge') {
      ctx.moveTo(sn.pt.x, sn.pt.y - r);
      ctx.lineTo(sn.pt.x + r, sn.pt.y);
      ctx.lineTo(sn.pt.x, sn.pt.y + r);
      ctx.lineTo(sn.pt.x - r, sn.pt.y);
      ctx.closePath();
    } else {
      ctx.arc(sn.pt.x, sn.pt.y, r * 0.7, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Live + Text annotation placement preview
  if (state.tool === 'addText' && state.pointerWorld) {
    const txt = ($('epbTextInput')?.value || '').trim();
    if (txt) {
      const sz = Math.max(6, Math.min(72, Number($('epbTextSizeInput')?.value) || 12));
      const col = $('epbTextColorInput')?.value || '#d11b24';
      const bold = Boolean($('epbTextBoldCheck')?.checked);
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.font = `${bold ? '700' : '500'} ${sz}px Inter, 'Noto Sans Devanagari', Arial, sans-serif`;
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, state.pointerWorld.x, state.pointerWorld.y);
      ctx.restore();
    }
  }

  // Verified original PDF label pins (from Verify label on original sheet)
  if (state.verifiedLabelHits && state.verifiedLabelHits.length) {
    const z = state.view.zoom;
    const rr = 14 / z;
    ctx.save();
    for (const vh of state.verifiedLabelHits) {
      ctx.beginPath();
      ctx.arc(vh.x, vh.y, rr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2.4 / z;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(vh.x - rr * 1.45, vh.y);
      ctx.lineTo(vh.x + rr * 1.45, vh.y);
      ctx.moveTo(vh.x, vh.y - rr * 1.45);
      ctx.lineTo(vh.x, vh.y + rr * 1.45);
      ctx.lineWidth = 1.3 / z;
      ctx.stroke();

      const tagTxt = vh.source === 'pdf-text' ? `PDF text: ${vh.label}` : `Layer: ${vh.label}`;
      drawTag(vh.x, vh.y - rr - 11 / z, tagTxt, '#b45309', '#ffffff');
    }
    ctx.restore();
  }

  ctx.restore();

  updateScaleHud();
  if (state.options.overview) drawOverview();
}

function drawWelcomeSample() {
  ctx.fillStyle = '#f8f3e8';
  ctx.fillRect(0, 0, 840, 580);
  for (const wp of WELCOME_PLOTS) {
    ctx.beginPath();
    wp.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    if (wp.highlight) {
      ctx.fillStyle = 'rgba(217, 91, 55, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#473026';
      ctx.lineWidth = 2.4;
    } else {
      ctx.fillStyle = 'rgba(248, 243, 232, 0.7)';
      ctx.fill();
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = 1.4;
    }
    ctx.stroke();
    const c = polygonCentroid(wp.pts);
    ctx.font = wp.highlight ? 'bold 19px Georgia, serif' : '600 15px Georgia, serif';
    ctx.fillStyle = wp.highlight ? '#b83f1d' : '#657082';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wp.name, c.x, c.y);
  }
}

function drawLoadedSheets() {
  for (const sheet of state.sheets) {
    if (!sheet.visible) continue;
    const sx = sheet.offsetX || 0;
    const sy = sheet.offsetY || 0;

    ctx.save();
    ctx.shadowColor = 'rgba(38, 42, 91, 0.12)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx, sy, sheet.width, sheet.height);
    ctx.restore();

    if (sheet.canvas && (sheet.kind === 'canvas' || sheet.kind === 'image')) {
      ctx.save();
      if (sheet.fadeText === 'names') ctx.globalAlpha = 0.78;
      else if (sheet.fadeText === 'all') ctx.globalAlpha = 0.55;
      ctx.drawImage(sheet.canvas, sx, sy, sheet.width, sheet.height);
      ctx.restore();
    }

    if (sheet.kind === 'blank') {
      ctx.save();
      ctx.strokeStyle = '#eef1f6';
      ctx.lineWidth = 1;
      for (let x = sx; x <= sx + sheet.width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, sy); ctx.lineTo(x, sy + sheet.height); ctx.stroke();
      }
      for (let y = sy; y <= sy + sheet.height; y += 40) {
        ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + sheet.width, y); ctx.stroke();
      }
      ctx.restore();
    }

    const viewBounds = getViewportWorldBounds(24);
    const matchedSet = state.highlightedPlotName
      ? new Set(
          state.highlightedPlotName
            .split(',')
            .map((s) => normalizeDigits(s).trim().toLowerCase())
            .filter(Boolean),
        )
      : null;

    for (const layer of sheet.layers || []) {
      if (!layer.visible) continue;
      if (state.layerFilter !== 'all' && state.layerFilter !== layer.id) continue;
      const ox = sx + (layer.offsetX || 0);
      const oy = sy + (layer.offsetY || 0);
      const stroke = sheet.lineColor && sheet.lineColor !== '#000000' ? sheet.lineColor : layer.color;
      const dense = (layer.plots || []).length > 400;
      const baseLw = layer.lineMm ? layer.lineMm * 3.7795 : (sheet.lineWidth || (dense ? 1.0 : 1.5));
      const normalLw = Math.max(0.7, Math.min(3.2, baseLw)) / state.view.zoom;
      const matchLw = 2.6 / state.view.zoom;
      const textAlpha = (layer.opacity ?? 1) * (sheet.fadeText === 'all' ? 0.25 : sheet.fadeText === 'names' ? 0.5 : 1);
      const allowLabels = !sheet.mapOnly && state.options.labels;
      const labelFontPx = Math.max(9.5, Math.min(14, dense ? 10.5 : 13)) / state.view.zoom;

      ctx.save();
      ctx.globalAlpha = layer.opacity ?? 1;
      for (const lp of layer.plots || []) {
        const b = lp.bbox;
        if (
          b &&
          (b.maxX + ox < viewBounds.minX ||
            b.minX + ox > viewBounds.maxX ||
            b.maxY + oy < viewBounds.minY ||
            b.minY + oy > viewBounds.maxY)
        ) {
          continue;
        }
        const plotKey = normalizeDigits(lp.name).trim().toLowerCase();
        const plotKeyNoZero = plotKey.replace(/^0+(?=\d)/, '');
        const isMatched =
          matchedSet && (matchedSet.has(plotKey) || matchedSet.has(plotKeyNoZero));

        ctx.beginPath();
        lp.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + ox, p.y + oy) : ctx.lineTo(p.x + ox, p.y + oy)));
        ctx.closePath();
        if (isMatched) {
          ctx.fillStyle = 'rgba(217, 91, 55, 0.28)';
          ctx.fill();
          ctx.strokeStyle = '#d95b37';
          ctx.lineWidth = matchLw;
        } else {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = normalLw;
        }
        ctx.stroke();

        const screenW = b ? b.w * state.view.zoom : 40;
        const screenH = b ? b.h * state.view.zoom : 24;
        const fitsLabel = !dense ? screenW >= 18 && screenH >= 10 : screenW >= 24 && screenH >= 14;
        if (!lp.unlabeled && (isMatched || (allowLabels && fitsLabel))) {
          const cx = lp.cx != null ? lp.cx : (lp._c || (lp._c = polygonCentroid(lp.pts))).x;
          const cy = lp.cy != null ? lp.cy : (lp._c || (lp._c = polygonCentroid(lp.pts))).y;
          ctx.save();
          ctx.globalAlpha = isMatched ? 1 : textAlpha;
          ctx.font = `700 ${isMatched ? Math.max(12 / state.view.zoom, labelFontPx * 1.15) : labelFontPx}px Inter, Arial, sans-serif`;
          ctx.fillStyle = isMatched ? '#b83f1d' : stroke;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(lp.name), cx + ox, cy + oy);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // Custom text annotations added via Edit PDF + Text
    for (const tx of sheet.customTexts || []) {
      ctx.save();
      ctx.font = `${tx.bold ? '700' : '500'} ${tx.size || 12}px Inter, 'Noto Sans Devanagari', Arial, sans-serif`;
      ctx.fillStyle = tx.color || '#d11b24';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(tx.text), sx + tx.x, sy + tx.y);
      ctx.restore();
    }
  }
}

function drawPolygonPlot(plot, isSel, ftPerPx) {
  const pts = plot.pts;
  if (!pts || pts.length < 3) return;
  const colors = plotColors(plot, '#007a63', state.classificationToolsEnabled);
  const color = colors.fill;

  ctx.save();
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = isSel ? `${color}30` : `${color}1a`;
  ctx.fill();
  ctx.strokeStyle = isSel ? '#d95b37' : colors.stroke;
  ctx.lineWidth = (isSel ? 2.8 : 2) / state.view.zoom;
  ctx.stroke();

  if (state.options.labels) {
    const c = polygonCentroid(pts);
    const sqft = polygonAreaPx(pts) * ftPerPx * ftPerPx;
    const areaStr = formatArea(sqft, state.units.areaUnit, state.units, state.lang);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${13 / state.view.zoom}px Inter, Arial, sans-serif`;
    ctx.fillStyle = '#212445';
    ctx.fillText(`${plot.locked ? '🔒 ' : ''}${plot.name}`, c.x, c.y - 7 / state.view.zoom);
    ctx.font = `700 ${11 / state.view.zoom}px Inter, Arial, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(areaStr, c.x, c.y + 8 / state.view.zoom);
  }

  if (state.options.sideLengths && (isSel || state.plots.length <= 12)) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const lenPx = dist(a, b);
      if (lenPx * state.view.zoom < 34) continue;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const label = formatLength(lenPx * ftPerPx, state.units.lengthUnit, state.units, state.lang);
      drawTag(mid.x, mid.y, label, 'rgba(255,255,255,0.9)', '#212445');
    }
  }

  const showCorners =
    state.options.cornerNames === 'always' ||
    (state.options.cornerNames === 'dim' && isSel) ||
    (state.options.cornerNames === 'fade' && isSel && Date.now() - state.lastActionAt < 4000);

  // Midpoint-insert (+) handles on edges of selected unlocked plot
  if (isSel && !plot.locked && !state.options.lockCorners && pts.length >= 3) {
    const z = state.view.zoom;
    const hr = 4.5 / z;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (dist(a, b) * z < 36) continue;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      ctx.beginPath();
      ctx.arc(mx, my, hr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 118, 110, 0.9)';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 / z;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mx - hr * 0.5, my);
      ctx.lineTo(mx + hr * 0.5, my);
      ctx.moveTo(mx, my - hr * 0.5);
      ctx.lineTo(mx, my + hr * 0.5);
      ctx.stroke();
    }
  }

  pts.forEach((pt, idx) => {
    const isVertSel = isSel && state.selectedVertexIdx === idx;
    if (isSel || showCorners) {
      if (isVertSel && state.activeSharedVertices.length > 0) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10 / state.view.zoom, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(15, 118, 110, 0.75)';
        ctx.lineWidth = 2 / state.view.zoom;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (isVertSel ? 6 : 4) / state.view.zoom, 0, Math.PI * 2);
      ctx.fillStyle = isVertSel ? '#d95b37' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.6 / state.view.zoom;
      ctx.strokeStyle = isSel ? '#d95b37' : color;
      ctx.stroke();
    }
    if (showCorners) {
      ctx.font = `700 ${10 / state.view.zoom}px Inter, Arial, sans-serif`;
      ctx.fillStyle = '#27265c';
      ctx.fillText(cornerName(idx), pt.x + 8 / state.view.zoom, pt.y - 8 / state.view.zoom);
    }
  });
  ctx.restore();
}

function drawTag(x, y, text, bg, fg) {
  ctx.save();
  const fs = 10.5 / state.view.zoom;
  ctx.font = `700 ${fs}px Inter, Arial, sans-serif`;
  const w = ctx.measureText(text).width + 8 / state.view.zoom;
  const h = fs + 5 / state.view.zoom;
  ctx.fillStyle = bg;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawOverview() {
  const ow = overviewCanvas.width;
  const oh = overviewCanvas.height;
  overviewCtx.fillStyle = '#ece7db';
  overviewCtx.fillRect(0, 0, ow, oh);
  const b = getPrimaryBounds();
  const s = Math.min((ow - 12) / b.w, (oh - 12) / b.h);
  const ox = (ow - b.w * s) / 2;
  const oy = (oh - b.h * s) / 2;

  overviewCtx.fillStyle = '#ffffff';
  overviewCtx.fillRect(ox, oy, b.w * s, b.h * s);

  for (const p of state.plots) {
    overviewCtx.beginPath();
    p.pts.forEach((pt, i) => (i === 0 ? overviewCtx.moveTo(ox + pt.x * s, oy + pt.y * s) : overviewCtx.lineTo(ox + pt.x * s, oy + pt.y * s)));
    overviewCtx.closePath();
    overviewCtx.fillStyle = 'rgba(0, 122, 99, 0.35)';
    overviewCtx.fill();
  }

  const { w, h } = getCanvasSize();
  const tl = screenToWorld(0, 0);
  const br = screenToWorld(w, h);
  overviewCtx.strokeStyle = '#d95b37';
  overviewCtx.lineWidth = 1.5;
  overviewCtx.strokeRect(ox + tl.x * s, oy + tl.y * s, (br.x - tl.x) * s, (br.y - tl.y) * s);
}

function updateLoupe(sx, sy) {
  if (!state.options.magnifier || !state.mapLoaded) {
    loupeCanvas.hidden = true;
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const size = 132;
  loupeCanvas.hidden = false;
  loupeCanvas.style.left = `${Math.min(getCanvasSize().w - size - 8, sx + 18)}px`;
  loupeCanvas.style.top = `${Math.max(8, sy - size - 18)}px`;

  loupeCtx.clearRect(0, 0, size, size);
  loupeCtx.save();
  loupeCtx.beginPath();
  loupeCtx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  loupeCtx.clip();
  const srcSize = size / 2;
  loupeCtx.drawImage(canvas, (sx - srcSize / 2) * dpr, (sy - srcSize / 2) * dpr, srcSize * dpr, srcSize * dpr, 0, 0, size, size);
  loupeCtx.strokeStyle = state.options.pointerColor;
  loupeCtx.lineWidth = 1;
  loupeCtx.beginPath();
  loupeCtx.moveTo(size / 2, 0); loupeCtx.lineTo(size / 2, size);
  loupeCtx.moveTo(0, size / 2); loupeCtx.lineTo(size, size / 2);
  loupeCtx.stroke();
  loupeCtx.restore();
}

function updateScaleHud() {
  const pct = Math.round(state.view.zoom * 100);
  $('zoomPill').textContent = `${pct}%`;
  if (!state.mapLoaded) {
    $('mapHudLeft').hidden = true;
    $('scaleReadoutPill').hidden = true;
    return;
  }
  $('mapHudLeft').hidden = false;
  $('scaleReadoutPill').hidden = false;

  const ftPerCm = feetPerCmFromScale(state.scaleDenom) / state.view.zoom;
  $('scaleReadoutPill').textContent = `1 cm ≈ ${formatFeetInches(ftPerCm)}`;

  const rawFt = (feetPerPixelFromScale(state.scaleDenom) * 72) / state.view.zoom;
  const nice = [25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000].find((v) => v >= rawFt * 0.7) || 2500;
  const barPx = Math.max(40, Math.min(130, nice / (feetPerPixelFromScale(state.scaleDenom) / state.view.zoom)));
  $('scaleBarLabel').textContent = `${nice} ft`;
  $('scaleBarLine').style.width = `${Math.round(barPx)}px`;
}

// ---------- Map Loading ----------
function activateMap(sheet, projectName, initialScale = 3960, confirmed = false) {
  state.sheets = [sheet];
  state.projectName = projectName || sheet.name;
  state.projectNotes = sheet.metaNote || '';
  state.projectId = `proj-${Date.now()}`;
  state.mapLoaded = true;
  state.plots = [];
  state.selectedPlotId = null;
  state.checkedPlotIds = [];
  state.highlightedPlotName = null;
  state.overlapPoly = null;
  state.overlapLabel = '';
  state.divisionPreview = null;
  state.maujaBoundary = null;
  state.boundaryLocked = false;
  state.scaleDenom = initialScale;
  state.scaleConfirmed = confirmed;
  state.scaleBannerDismissed = confirmed;
  state.layerFilter = 'all';
  state.undoStack = [];
  state.redoStack = [];
  state.drawPts = [];
  state.measurePts = [];
  state.batwaraPts = [];

  $('projectNotesInput').value = state.projectNotes;
  setTool('pan');
  if (isMobileLayout()) {
    setMobileView('map');
  }
  fitWholeMap();
  requestAnimationFrame(() => { resizeCanvas(); fitWholeMap(); });
  persistProject(true);
  renderAll();

  if (sheet.kind === 'vector-pdf') {
    const totalPolys = (sheet.layers || []).reduce((s, l) => s + (l.plots || []).length, 0);
    const meta = sheet.metaNote ? ` · ${sheet.metaNote}` : '';
    setStatus(`Loaded ${sheet.layers.length} PDF layer(s) · ${totalPolys.toLocaleString('en-IN')} vector plots${meta}`);
  } else if (sheet.kind === 'vector-example' && sheet.layers?.length > 1) {
    setStatus(t(state.lang, 'twoLayerHint'));
  } else {
    setStatus(`${sheet.name} (${sheet.width}×${sheet.height}px)`);
  }
}

function loadA0Example() {
  activateMap(createA0ExampleSheet(), 'A0 example.pdf', 3960, false);
}

async function handleMapFile(file, asAdditionalSheet = false) {
  try {
    showToast(`Loading ${file.name}…`);
    const sheet = await loadFileAsSheet(file);
    const fingerprint = await computeBlobFingerprint(file, file.name);
    if (fingerprint) sheet.fingerprint = fingerprint;
    sheet.source = 'local-upload';
    const existingSaved = findDuplicateSavedSheet(state.savedSheets, {
      fingerprint,
      identityKey: buildSavedSheetIdentityKey(sheet.sheetMeta || {}),
    });

    const fileId = `file-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const stored = await saveStoredFile(fileId, file, { name: file.name, type: file.type });
    if (stored) sheet.fileId = fileId;

    if (asAdditionalSheet && state.mapLoaded) {
      sheet.offsetX = state.sheets.length * 40;
      state.sheets.push(sheet);
      persistProject(true);
      renderAll();
      showToast(existingSaved
        ? `Added sheet: ${file.name} (already saved offline as "${existingSaved.name}")`
        : `Added sheet: ${file.name}`);
    } else {
      activateMap(sheet, file.name, 3960, false);
      persistProject(true);
      if (existingSaved) {
        showToast(`Loaded "${file.name}" — identical sheet is already saved offline as "${existingSaved.name}".`);
      } else if (!stored) {
        showToast(`Loaded "${file.name}", but browser storage could not persist it offline.`);
      } else {
        showToast(`Loaded: ${file.name}. Use "Save current sheet offline" to keep it in Saved Map Sheets.`);
      }
    }
    syncSaveCurrentSheetButton();
  } catch (err) {
    showToast(err.message || 'Could not load file.');
  }
}

function startFresh() {
  state.mapLoaded = false;
  state.sheets = [];
  state.plots = [];
  state.selectedPlotId = null;
  state.checkedPlotIds = [];
  state.highlightedPlotName = null;
  state.verifiedLabelHits = [];
  state.overlapPoly = null;
  state.overlapLabel = '';
  state.divisionPreview = null;
  state.maujaBoundary = null;
  state.boundaryLocked = false;
  state.reconciliationNotes = {};
  state.projectNotes = '';
  $('projectNotesInput').value = '';
  state.drawPts = [];
  state.measurePts = [];
  state.batwaraPts = [];
  if (idbSaveTimer) {
    clearTimeout(idbSaveTimer);
    idbSaveTimer = null;
  }
  void clearActiveWorkspace().then(() => garbageCollectUnusedFiles());
  state.view = { x: 0, y: 0, zoom: 1, rotation: 0 };
  setStatus(t(state.lang, 'openPdfToBegin'));
  $('savedBadge').hidden = true;
  renderAll();
}

// ---------- Tools & Interactions ----------
function setTool(tool, { cancelDraft = false } = {}) {
  const wasMaujaBoundary = state.maujaBoundaryMode;
  state.tool = tool;
  // Preserve an ordinary unfinished polygon while temporarily using another
  // tool. Escape is the explicit cancel action; Mauja tracing stays isolated.
  if (cancelDraft || wasMaujaBoundary) state.drawPts = [];
  state.measurePts = [];
  state.batwaraPts = [];
  state.maujaBoundaryMode = false;
  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  if (state.mapLoaded) {
    const hints = {
      pan: t(state.lang, 'panHint'),
      draw: t(state.lang, 'drawHint'),
      measure: t(state.lang, 'measureHint'),
      autodetect: t(state.lang, 'autoDetectHint'),
      moveSheet: t(state.lang, 'moveSheetHint'),
      batwara: t(state.lang, 'batwaraHint'),
    };
    setStatus(hints[tool] || '');
  }
  canvas.style.cursor = tool === 'pan' ? 'grab' : tool === 'moveSheet' ? 'move' : 'crosshair';
  drawCanvas();
}

function isMobileLayout() {
  return window.matchMedia('(max-width: 900px)').matches;
}

function setMobileView(view) {
  state.mobileView = view;
  const wb = $('workbench');
  if (wb) wb.dataset.mobileView = view;
  document.querySelectorAll('.mobile-nav-btn[data-mobile-view]').forEach((btn) => {
    const active = btn.dataset.mobileView === view;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  if (view === 'map') {
    requestAnimationFrame(() => {
      resizeCanvas();
      drawCanvas();
    });
  } else if (view === 'plots') {
    renderAreaReportTab();
    renderSurveyTab();
  }
}

function setResultTab(tab) {
  state.resultTab = tab;
  document.querySelectorAll('.result-tab[data-result-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.resultTab === tab);
  });
  $('tabPanePlots').hidden = tab !== 'plots';
  $('tabPaneArea').hidden = tab !== 'area';
  $('tabPaneSurvey').hidden = tab !== 'survey';
  if (tab === 'area') renderAreaReportTab();
  if (tab === 'survey') renderSurveyTab();

  if (isMobileLayout()) {
    setMobileView('plots');
    if (tab === 'area') {
      $('tabPaneArea').classList.remove('mobile-collapsed');
      $('mobileAreaSecBtn')?.setAttribute('aria-expanded', 'true');
      $('mobileAreaSecBtn')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (tab === 'survey') {
      $('tabPaneSurvey').classList.remove('mobile-collapsed');
      $('mobileSurveySecBtn')?.setAttribute('aria-expanded', 'true');
      $('mobileSurveySecBtn')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      $('plotsPanel').scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
}

function addPlot(pts, name, color, layer = '', metadata = {}) {
  if (!pts || pts.length < 3) return null;
  pushUndo();
  const id = `plot-${Date.now()}-${Math.floor(Math.random() * 999)}`;
  const plot = {
    id,
    name: name || String(state.plots.length + 1),
    pts: pts.map((p) => ({ x: p.x, y: p.y })),
    color: color || PLOT_COLORS[state.plots.length % PLOT_COLORS.length],
    locked: false,
    layer: layer || '',
    notes: '',
    landClass: '',
    landClassSource: '',
    featureClass: '',
    featureClassSource: '',
    colorMode: 'manual',
    classificationColorOptIn: false,
    ...metadata,
  };
  state.plots.push(plot);
  state.selectedPlotId = id;
  state.selectedVertexIdx = null;
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const sqft = polygonAreaPx(plot.pts) * ftPerPx * ftPerPx;
  persistProject();
  renderAll();
  showToast(t(state.lang, 'plotAdded', { name: plot.name, area: formatArea(sqft, state.units.areaUnit, state.units, state.lang) }));
  return plot;
}

function finishDraw() {
  if (state.drawPts.length < 3) {
    state.drawPts = [];
    drawCanvas();
    return;
  }
  if (state.maujaBoundaryMode) {
    pushUndo();
    state.maujaBoundary = state.drawPts.map((p) => ({ x: p.x, y: p.y }));
    state.drawPts = [];
    state.maujaBoundaryMode = false;
    state.boundaryLocked = true;
    const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
    state.maujaTargetSqFt = polygonAreaPx(state.maujaBoundary) * ftPerPx * ftPerPx;
    setTool('pan');
    persistProject();
    renderAll();
    showToast('Mauja boundary locked.');
    return;
  }
  const plotName = `P${state.plots.length + 1}`;
  addPlot(state.drawPts, plotName);
  state.drawPts = [];
  drawCanvas();
}

function normalizePlotToken(v) {
  return normalizeDigits(String(v ?? '')).trim().toLowerCase();
}

function tokenMatches(candidateRaw, targetRaw) {
  const c = normalizePlotToken(candidateRaw);
  const tkn = normalizePlotToken(targetRaw);
  if (!c || !tkn) return false;
  if (c === tkn) return true;
  const cNoZ = c.replace(/^0+(?=\d)/, '');
  const tNoZ = tkn.replace(/^0+(?=\d)/, '');
  return cNoZ === tNoZ;
}

function findPlotByQuery(rawQuery) {
  const q = normalizeDigits(rawQuery || '').trim();
  if (!q) return;
  const parts = q.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return;

  // 1) Worked plots match
  const wpHits = state.plots.filter((p) => parts.some((tkn) => tokenMatches(p.name, tkn)));

  // 2) Vector plots match (active filter first, then fallback across all sheets/layers)
  const activeVec = getAllVectorPlots(false);
  let vpHits = activeVec.filter((v) => !v.unlabeled && parts.some((tkn) => tokenMatches(v.name, tkn)));
  let usedCrossLayer = false;

  if (!vpHits.length && state.layerFilter !== 'all') {
    const allVec = getAllVectorPlots(true);
    const cross = allVec.filter((v) => !v.unlabeled && parts.some((tkn) => tokenMatches(v.name, tkn)));
    if (cross.length) {
      vpHits = cross;
      usedCrossLayer = true;
      state.layerFilter = 'all';
      $('topLayerFilter').value = 'all';
      $('searchLayerSelect').value = 'all';
    }
  }

  // 3) Partial/substring fallback (e.g. searching "12" matches "12/1" or "12A")
  if (!wpHits.length && !vpHits.length) {
    const allVec = getAllVectorPlots(true);
    const partial = allVec.filter((v) => {
      const vn = normalizePlotToken(v.name);
      return !v.unlabeled && parts.some((tkn) => vn.startsWith(normalizePlotToken(tkn)));
    });
    if (partial.length) {
      vpHits = partial;
      if (state.layerFilter !== 'all') {
        state.layerFilter = 'all';
        $('topLayerFilter').value = 'all';
        $('searchLayerSelect').value = 'all';
        usedCrossLayer = true;
      }
    }
  }

  if (wpHits.length || vpHits.length) {
    const matchedNames = [
      ...wpHits.map((p) => p.name),
      ...vpHits.map((v) => v.name),
    ];
    state.highlightedPlotName = [...new Set(matchedNames)].join(',');
    if (wpHits.length) state.selectedPlotId = wpHits[0].id;

    const allPts = [
      ...wpHits.flatMap((p) => p.pts),
      ...vpHits.flatMap((v) => v.pts),
    ];
    if (isMobileLayout()) setMobileView('map');
    requestAnimationFrame(() => focusOnPolygon(allPts));
    renderAll();

    const layerNames = [...new Set(vpHits.map((v) => v.layerName))];
    const total = wpHits.length + vpHits.length;
    if (total === 1 && vpHits.length === 1) {
      showToast(`Found plot ${vpHits[0].name} on ${vpHits[0].layerName}${usedCrossLayer ? ' (filter cleared)' : ''}.`);
    } else if (total > 0) {
      showToast(`Found ${total} match(es)${layerNames.length ? ` on ${layerNames.join(', ')}` : ''}.`);
    }
    return;
  }

  // 4) Fallback raw detected text labels (e.g. raster/scanned PDF with OCR text layer)
  for (const s of state.sheets) {
    const lbl = (s.detectedLabels || []).find((l) => parts.some((tkn) => tokenMatches(l.label, tkn)));
    if (lbl) {
      state.highlightedPlotName = parts.join(',');
      if (isMobileLayout()) setMobileView('map');
      requestAnimationFrame(() => focusOnPolygon([{ x: lbl.x - 40, y: lbl.y - 40 }, { x: lbl.x + 40, y: lbl.y + 40 }]));
      showToast(`Jumped to label ${lbl.label}.`);
      return;
    }
  }
  showToast(t(state.lang, 'plotNotFound', { q: parts.join(', ') }));
}

function verifyPlotLabelOnSheet() {
  const btn = $('verifyOrigLabelBtn');
  if (state.verifiedLabelHits.length) {
    state.verifiedLabelHits = [];
    if (btn) btn.textContent = 'Verify label on original sheet';
    drawCanvas();
    showToast('Cleared original-sheet label pin.');
    return;
  }
  const selPlot = state.plots.find((p) => p.id === state.selectedPlotId);
  const raw = ($('sidebarFindInput')?.value || $('topFindInput')?.value || selPlot?.name || '').trim();
  if (!raw) {
    showToast('Enter a plot number or select a plot first.');
    return;
  }
  const hits = findOriginalSheetLabels(state.sheets, raw, getAllVectorPlots(true));
  if (!hits.length) {
    showToast(`No original sheet label found for "${raw}".`);
    return;
  }
  state.verifiedLabelHits = hits;
  if (btn) btn.textContent = `Clear verified pin (${hits.length})`;
  if (isMobileLayout()) setMobileView('map');
  const box = hits.flatMap((h) => [{ x: h.x - 60, y: h.y - 60 }, { x: h.x + 60, y: h.y + 60 }]);
  requestAnimationFrame(() => focusOnPolygon(box));
  drawCanvas();
  const srcTxt = hits[0].source === 'pdf-text' ? 'original PDF text layer' : hits[0].sheetName;
  showToast(`Verified ${hits.length} label(s) for "${raw}" on ${srcTxt}.`);
}

function pointToSegDist(pt, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

function findBestAutoDetectPlot(rawW, isTouch = false) {
  const candidates = getAllVectorPlots(false);
  if (!candidates.length) return null;

  // Pass 1: strict interior containment, preferring smallest polygon area
  const inside = [];
  for (const v of candidates) {
    const b = v.bbox;
    if (b && (rawW.x < b.minX || rawW.x > b.maxX || rawW.y < b.minY || rawW.y > b.maxY)) continue;
    if (pointInPolygon(rawW, v.pts)) inside.push(v);
  }
  if (inside.length) {
    inside.sort((a, b) => (a.areaPx || 0) - (b.areaPx || 0));
    return inside[0];
  }

  // Pass 2: touch/sliver tolerance near boundary
  const tol = (isTouch ? 14 : 8) / Math.max(MIN_ZOOM, state.view.zoom);
  let best = null;
  let bestD = tol;
  for (const v of candidates) {
    const b = v.bbox;
    if (b && (rawW.x < b.minX - tol || rawW.x > b.maxX + tol || rawW.y < b.minY - tol || rawW.y > b.maxY + tol)) continue;
    for (let i = 0; i < v.pts.length; i++) {
      const d = pointToSegDist(rawW, v.pts[i], v.pts[(i + 1) % v.pts.length]);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
  }
  return best;
}

function runBatwaraSplit(plot, splitParts, labels = null) {
  if (!plot || !splitParts || splitParts.length < 2) return;
  pushUndo();
  const idx = state.plots.findIndex((p) => p.id === plot.id);
  if (idx === -1) return;
  const created = splitParts.map((pts, i) => ({
    id: `plot-${Date.now()}-${i}`,
    name: labels && labels[i] ? `${plot.name}-${labels[i]}` : `${plot.name}-${String.fromCharCode(65 + i)}`,
    pts,
    color: plot.color || PLOT_COLORS[(idx + i) % PLOT_COLORS.length],
    locked: false,
    layer: plot.layer || '',
    notes: labels && labels[i] ? `Shareholder: ${labels[i]}` : '',
    status: 'split',
    landClass: plot.landClass || '',
    landClassSource: plot.landClassSource || '',
    featureClass: plot.featureClass || '',
    featureClassSource: plot.featureClassSource || '',
    colorMode: plot.colorMode || 'manual',
    classificationColorOptIn: plot.classificationColorOptIn === true,
  }));
  state.plots.splice(idx, 1, ...created);
  state.selectedPlotId = created[0].id;
  state.batwaraPts = [];
  state.divisionPreview = null;
  state.divisionLabels = null;
  persistProject();
  renderAll();
  showToast(`Split into ${created.map((c) => c.name).join(', ')}.`);
}

// ---------- Canvas Pointer & Multi-Touch Pinch-Zoom Events ----------
let dragMode = null;
let dragStart = { x: 0, y: 0 };
let viewStart = { x: 0, y: 0 };
let sheetStart = { x: 0, y: 0 };
const activePointers = new Map(); // pointerId -> { sx, sy, cx, cy }
let pinchState = null; // { startDist, startZoom, midSx, midSy }
let lastTapInfo = { time: 0, x: 0, y: 0 };

function getTwoPointerMetrics() {
  const arr = [...activePointers.values()];
  if (arr.length < 2) return null;
  const [a, b] = arr;
  return {
    dist: Math.max(10, Math.hypot(b.sx - a.sx, b.sy - a.sy)),
    midSx: (a.sx + b.sx) / 2,
    midSy: (a.sy + b.sy) / 2,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  state.lastActionAt = Date.now();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const rawW = screenToWorld(sx, sy);
  const wp = maybeSnap(rawW);
  const isTouch = e.pointerType === 'touch';

  activePointers.set(e.pointerId, { sx, sy, cx: e.clientX, cy: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch {}

  // Seamless 2-finger pinch-to-zoom + pan in any mode
  if (activePointers.size === 2 && state.mapLoaded) {
    const m = getTwoPointerMetrics();
    pinchState = {
      lastDist: m.dist,
      lastMidSx: m.midSx,
      lastMidSy: m.midSy,
    };
    dragMode = 'pinch';
    return;
  }

  if (e.button === 2) {
    if (state.tool === 'draw' && state.drawPts.length) { state.drawPts.pop(); drawCanvas(); }
    else if (state.tool === 'measure' && state.measurePts.length) { state.measurePts.pop(); drawCanvas(); }
    else if (state.tool === 'batwara' && state.batwaraPts.length) { state.batwaraPts.pop(); drawCanvas(); }
    return;
  }

  // Touch double-tap to zoom in smoothly at tapped point (pan mode only)
  if (isTouch && state.tool === 'pan' && state.mapLoaded && activePointers.size === 1) {
    const now = Date.now();
    if (now - lastTapInfo.time < 300 && Math.hypot(sx - lastTapInfo.x, sy - lastTapInfo.y) < 28) {
      lastTapInfo = { time: 0, x: 0, y: 0 };
      zoomAtScreenPoint(sx, sy, state.view.zoom * 1.9);
      return;
    }
    lastTapInfo = { time: now, x: sx, y: sy };
  }

  if (state.alignPickKey) {
    const key = state.alignPickKey;
    // Snap cleanly to closest corner on any vector plot within 22 screen px
    const snapTol = 22 / Math.max(MIN_ZOOM, state.view.zoom);
    let snapped = { x: rawW.x, y: rawW.y };
    let bestD = snapTol;
    for (const v of getAllVectorPlots(false)) {
      for (const pt of v.pts) {
        const d = dist(pt, rawW);
        if (d < bestD) { bestD = d; snapped = { x: pt.x, y: pt.y }; }
      }
    }
    state.alignAnchors[key] = snapped;
    state.alignPickKey = null;
    drawCanvas();
    window.dispatchEvent(new CustomEvent('bhumitra:align-picked', { detail: { key, pt: snapped } }));
    return;
  }

  if (state.isSpaceDown || (!state.mapLoaded && e.button === 0)) {
    dragMode = 'pan';
    dragStart = { x: e.clientX, y: e.clientY };
    viewStart = { x: state.view.x, y: state.view.y };
    return;
  }

  if (state.tool === 'pan') {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (sel && !sel.locked && !state.options.lockCorners) {
      const thresh = (isTouch ? 18 : 10) / state.view.zoom;
      const vIdx = sel.pts.findIndex((pt) => dist(pt, rawW) <= thresh);
      if (vIdx !== -1) {
        pushUndo();
        state.selectedVertexIdx = vIdx;
        state.activeSharedVertices = state.options.sharedBoundary
          ? findSharedVertexMatches(state.plots, sel.id, vIdx, 2.5)
          : [];
        dragMode = 'vertex';
        drawCanvas();
        return;
      }
      const midHit = findNearestMidpointHandle(rawW, sel.pts, thresh);
      if (midHit && dist(sel.pts[midHit.edgeIdx], sel.pts[(midHit.edgeIdx + 1) % sel.pts.length]) * state.view.zoom >= 36) {
        pushUndo();
        sel.pts = insertPolygonVertexAt(sel.pts, midHit.edgeIdx, midHit.pt);
        state.selectedVertexIdx = midHit.edgeIdx + 1;
        state.activeSharedVertices = [];
        dragMode = 'vertex';
        persistProject();
        renderAll();
        showToast(`Inserted corner ${cornerName(state.selectedVertexIdx)} — drag to reshape or press Delete to remove.`);
        return;
      }
    }

    const hitPlot = [...state.plots]
      .filter((p) => pointInPolygon(rawW, p.pts))
      .sort((a, b) => polygonAreaPx(a.pts) - polygonAreaPx(b.pts))[0];
    if (hitPlot) {
      state.selectedPlotId = hitPlot.id;
      state.selectedVertexIdx = null;
      renderAll();
    } else {
      state.selectedVertexIdx = null;
    }
    dragMode = 'pan';
    dragStart = { x: e.clientX, y: e.clientY };
    viewStart = { x: state.view.x, y: state.view.y };
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (state.tool === 'addText' && state.sheets.length) {
    const inp = $('epbTextInput');
    const txt = (inp?.value || '').trim();
    if (!txt) {
      showToast('Enter text first, then click on the map to place it.');
      if (inp) inp.focus();
      return;
    }
    const size = Math.max(6, Math.min(72, Number($('epbTextSizeInput')?.value) || 12));
    const color = $('epbTextColorInput')?.value || '#d11b24';
    const bold = Boolean($('epbTextBoldCheck')?.checked);
    const topSheet = state.sheets[state.sheets.length - 1];
    if (!Array.isArray(topSheet.customTexts)) topSheet.customTexts = [];
    topSheet.customTexts.push({
      text: txt,
      x: wp.x - (topSheet.offsetX || 0),
      y: wp.y - (topSheet.offsetY || 0),
      size,
      color,
      bold,
    });
    if ($('epbAutoIncCheck')?.checked && inp) {
      inp.value = incrementLabelText(txt);
    }
    persistProject();
    drawCanvas();
    showToast(`Placed "${txt}"${$('epbAutoIncCheck')?.checked && inp ? ` · next: "${inp.value}"` : ''}`);
    return;
  }

  if (state.tool === 'moveSheet' && state.sheets.length) {
    dragMode = 'sheet';
    dragStart = { x: e.clientX, y: e.clientY };
    const topSheet = state.sheets[state.sheets.length - 1];
    sheetStart = { x: topSheet.offsetX || 0, y: topSheet.offsetY || 0 };
    return;
  }

  if (state.tool === 'draw' || state.maujaBoundaryMode) {
    const closeThresh = (isTouch ? 22 : 14) / state.view.zoom;
    if (state.drawPts.length >= 3 && dist(wp, state.drawPts[0]) < closeThresh) {
      finishDraw();
      return;
    }
    state.drawPts.push(wp);
    drawCanvas();
    return;
  }

  if (state.tool === 'autodetect') {
    const pf = state.options.pickFilter || 'both';
    if (pf === 'pan') {
      dragMode = 'pan';
      dragStart = { x: e.clientX, y: e.clientY };
      viewStart = { x: state.view.x, y: state.view.y };
      return;
    }
    if (pf === 'text' || pf === 'both') {
      const textThresh = (isTouch ? 24 : 16) / Math.max(0.4, state.view.zoom);
      for (let si = state.sheets.length - 1; si >= 0; si--) {
        const sh = state.sheets[si];
        const sx = sh.offsetX || 0;
        const sy = sh.offsetY || 0;
        const texts = sh.customTexts || [];
        for (let ti = texts.length - 1; ti >= 0; ti--) {
          const tx = texts[ti];
          if (Math.hypot(rawW.x - (sx + tx.x), rawW.y - (sy + tx.y)) <= textThresh) {
            const next = prompt('Edit annotation text (leave empty to delete):', tx.text);
            if (next === null) return;
            if (next.trim() === '') texts.splice(ti, 1);
            else tx.text = next.trim();
            persistProject();
            drawCanvas();
            return;
          }
        }
      }
      if (pf === 'text') {
        const wpHit = [...state.plots]
          .filter((p) => pointInPolygon(rawW, p.pts))
          .sort((a, b) => polygonAreaPx(a.pts) - polygonAreaPx(b.pts))[0];
        if (wpHit) {
          const next = prompt('Rename plot label:', wpHit.name);
          if (next && next.trim()) {
            pushUndo();
            wpHit.name = next.trim();
            persistProject();
            renderAll();
          }
          return;
        }
        showToast('Click an added text annotation or Worked Plot label to edit it.');
        return;
      }
    }
    const hit = findBestAutoDetectPlot(rawW, isTouch);
    if (hit) {
      const hc = polygonCentroid(hit.pts);
      const ha = hit.areaPx || polygonAreaPx(hit.pts);
      const existing = state.plots.find((p) => {
        const pc = polygonCentroid(p.pts);
        return Math.hypot(pc.x - hc.x, pc.y - hc.y) < 2 && Math.abs(polygonAreaPx(p.pts) - ha) < Math.max(4, ha * 0.02);
      });
      if (existing) {
        state.selectedPlotId = existing.id;
        renderAll();
        showToast(`Plot ${existing.name} is already in Worked Plots.`);
      } else {
        addPlot(hit.pts, hit.name, hit.color, hit.layerName);
      }
    } else if (!getAllVectorPlots(true).length) {
      showToast('No vector plot boundaries on this sheet — use Draw to trace corners.');
    } else {
      showToast('Tap inside a vector plot boundary to auto-detect it.');
    }
    return;
  }

  if (state.tool === 'measure') {
    state.measurePts.push(wp);
    drawCanvas();
    return;
  }

  if (state.tool === 'batwara') {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) {
      showToast(t(state.lang, 'noPlotSelected'));
      return;
    }
    state.batwaraPts.push(wp);
    if (state.batwaraPts.length === 2) {
      const parts = splitPolygonByLine(sel.pts, state.batwaraPts[0], state.batwaraPts[1]);
      if (parts) runBatwaraSplit(sel, parts);
      else {
        state.batwaraPts = [];
        showToast('Cut line must cross through the selected plot.');
      }
    }
    drawCanvas();
  }
});

canvas.addEventListener('pointermove', (e) => {
  state.lastActionAt = Date.now();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  state.pointerScreen = { x: sx, y: sy };
  state.pointerWorld = maybeSnap(screenToWorld(sx, sy));

  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { sx, sy, cx: e.clientX, cy: e.clientY });
  }

  if (dragMode === 'pinch' && activePointers.size >= 2 && pinchState) {
    const m = getTwoPointerMetrics();
    const scaleRatio = m.dist / pinchState.lastDist;
    const panDx = m.midSx - pinchState.lastMidSx;
    const panDy = m.midSy - pinchState.lastMidSy;
    zoomAtScreenPoint(pinchState.lastMidSx, pinchState.lastMidSy, state.view.zoom * scaleRatio, panDx, panDy);
    pinchState.lastDist = m.dist;
    pinchState.lastMidSx = m.midSx;
    pinchState.lastMidSy = m.midSy;
    return;
  }

  if (dragMode === 'pan') {
    state.view.x = viewStart.x + (e.clientX - dragStart.x);
    state.view.y = viewStart.y + (e.clientY - dragStart.y);
    requestRender();
  } else if (dragMode === 'vertex') {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (sel && state.selectedVertexIdx != null) {
      let nextPt = { x: state.pointerWorld.x, y: state.pointerWorld.y };
      if (state.options.autoAlign) {
        const redHit = snapToRedBoundary(nextPt, 28);
        if (redHit) {
          nextPt = { x: redHit.pt.x, y: redHit.pt.y };
          state.lastSnap = { kind: redHit.kind, pt: nextPt, label: 'Auto-align Red' };
        }
      }
      sel.pts[state.selectedVertexIdx] = nextPt;
      if (state.activeSharedVertices.length) {
        for (const m of state.activeSharedVertices) {
          const np = state.plots.find((p) => p.id === m.plotId);
          if (np && !np.locked && np.pts[m.vertexIdx]) {
            np.pts[m.vertexIdx] = { x: nextPt.x, y: nextPt.y };
          }
        }
      }
      renderPlotsList();
      if (state.resultTab === 'area') renderAreaReportTab();
      if (state.resultTab === 'survey') renderSurveyTab();
      requestRender();
    }
  } else if (dragMode === 'sheet' && state.sheets.length) {
    const topSheet = state.sheets[state.sheets.length - 1];
    topSheet.offsetX = sheetStart.x + (e.clientX - dragStart.x) / state.view.zoom;
    topSheet.offsetY = sheetStart.y + (e.clientY - dragStart.y) / state.view.zoom;
    requestRender();
  } else if (state.drawPts.length || state.measurePts.length || state.batwaraPts.length || state.lastSnap || state.tool === 'addText') {
    requestRender();
  }
  updateLoupe(sx, sy);
});

function handlePointerEnd(e) {
  activePointers.delete(e.pointerId);
  if (dragMode === 'pinch') {
    if (activePointers.size === 1) {
      // Smooth handoff back to 1-finger pan without jumping
      const [rem] = activePointers.values();
      dragMode = 'pan';
      dragStart = { x: rem.cx, y: rem.cy };
      viewStart = { x: state.view.x, y: state.view.y };
      pinchState = null;
      return;
    }
    pinchState = null;
  }
  if (dragMode === 'vertex' || dragMode === 'sheet') persistProject();
  state.activeSharedVertices = [];
  dragMode = null;
  if (state.tool === 'pan') canvas.style.cursor = 'grab';
}

canvas.addEventListener('pointerup', handlePointerEnd);
canvas.addEventListener('pointercancel', handlePointerEnd);

canvas.addEventListener('pointerleave', () => {
  loupeCanvas.hidden = true;
  if (state.lastSnap) { state.lastSnap = null; requestRender(); }
});

canvas.addEventListener('dblclick', (e) => {
  if (state.tool === 'draw' || state.maujaBoundaryMode) finishDraw();
  else if (state.tool === 'measure') { state.measurePts = []; drawCanvas(); }
  else if (state.tool === 'pan' && state.mapLoaded) {
    const rect = canvas.getBoundingClientRect();
    zoomAtScreenPoint(e.clientX - rect.left, e.clientY - rect.top, state.view.zoom * 1.6);
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener(
  'wheel',
  (e) => {
    if (!state.mapLoaded) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const factor = (e.deltaY < 0 ? 1.15 : 1 / 1.15) ** state.options.zoomSpeed;
    zoomAtScreenPoint(e.clientX - rect.left, e.clientY - rect.top, state.view.zoom * factor);
  },
  { passive: false },
);

function setZoom(z) {
  state.view.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  syncZoomControls();
  drawCanvas();
}

function syncZoomControls() {
  const pct = Math.round(state.view.zoom * 100);
  $('zoomSlider').value = pct;
  $('zoomInput').value = pct;
  $('rotSlider').value = Math.round(state.view.rotation);
}

// ---------- UI Rendering ----------
function updateHistoryButtons() {
  $('undoBtn').disabled = state.undoStack.length === 0;
  $('redoBtn').disabled = state.redoStack.length === 0;
}

function applyTranslations() {
  document.documentElement.lang = state.lang === 'hi' ? 'hi' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(state.lang, el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(state.lang, el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.langBtn === state.lang);
  });
  if (!state.mapLoaded) {
    setStatus(t(state.lang, 'openPdfToBegin'));
  } else if (state.sheets[0]?.kind === 'vector-example' && state.sheets[0].layers?.length > 1 && state.tool === 'pan') {
    setStatus(t(state.lang, 'twoLayerHint'));
  } else {
    const hints = {
      pan: t(state.lang, 'panHint'),
      draw: t(state.lang, 'drawHint'),
      measure: t(state.lang, 'measureHint'),
      autodetect: t(state.lang, 'autoDetectHint'),
      moveSheet: t(state.lang, 'moveSheetHint'),
      batwara: t(state.lang, 'batwaraHint'),
    };
    setStatus(hints[state.tool] || state.projectName);
  }
  updateUnitSelectors();
  renderAll();
}

function renderAll() {
  const loaded = state.mapLoaded;
  $('welcomeCard').hidden = loaded;
  $('mapLoadedCard').hidden = !loaded;
  $('loadA0Btn').hidden = loaded;
  $('backupNowBtn').hidden = !loaded;
  $('findPlotSection').hidden = !loaded;
  $('mapScaleSection').hidden = !loaded;
  $('mapSheetsAccordion').hidden = !loaded;
  $('editPdfToolBtn').hidden = !loaded;
  $('measureMaujaBtn').hidden = !loaded;
  $('saveProjectNowBtn').disabled = !loaded;
  syncSaveCurrentSheetButton();

  if (loaded) $('loadedMapName').textContent = state.projectName;

  ['boundaryLockBtn', 'vectorPdfBtn', 'expVectorPdfBtn', 'zoomOutBtn', 'zoomInBtn', 'zoomSlider',
    'zoomInput', 'fitMapBtn', 'rotLeftBtn', 'rotRightBtn', 'rotSlider', 'topLayerFilter',
    'topFindInput', 'topFindBtn', 'setMaujaAreaBtn'].forEach((id) => {
    $(id).disabled = !loaded;
  });

  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    const tool = btn.dataset.tool;
    if (tool === 'pan') btn.disabled = false;
    else if (tool === 'moveSheet') btn.disabled = !loaded;
    else if (tool === 'batwara') btn.disabled = !loaded || !state.selectedPlotId;
    else btn.disabled = !loaded;
  });

  $('deletePlotBtn').disabled = !state.selectedPlotId;
  $('expAreaCardBtn').disabled = !state.selectedPlotId;
  $('boundaryLockBtn').classList.toggle('locked', state.boundaryLocked);
  $('boundaryLockBtn').querySelector('span').textContent = t(
    state.lang,
    state.boundaryLocked ? 'boundaryLocked' : 'boundaryLock',
  );

  // Scale pills & banner
  $('scaleInlineVal').textContent = `1:${state.scaleDenom}`;
  const inchFt = (state.scaleDenom / 12).toFixed(1);
  const cmM = (state.scaleDenom / 100).toFixed(1);
  $('scaleEquivNote').textContent = SCALE_NOTES[state.scaleDenom] || `1 inch = ${inchFt} ft · 1 cm = ${cmM} m`;
  document.querySelectorAll('.scale-pill[data-scale]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.scale) === Number(state.scaleDenom));
  });

  const showBanner = loaded && !state.scaleConfirmed && !state.scaleBannerDismissed;
  $('scaleWarningBanner').hidden = !showBanner;
  $('scaleWarningText').textContent = t(state.lang, 'scaleWarning', { scale: state.scaleDenom });

  const pill = $('scaleStatusPill');
  pill.classList.toggle('confirmed', state.scaleConfirmed);
  $('scaleStatusText').textContent = state.scaleConfirmed
    ? `✓ 1:${state.scaleDenom} · ${t(state.lang, 'scaleConfirmed')}`
    : `⚠ 1:${state.scaleDenom} · ${t(state.lang, 'notReadSheet')}`;

  updateHistoryButtons();
  renderLayersAndQuickJumps();
  renderPlotsList();
  renderAreaReportTab();
  renderSurveyTab();
  renderRecentProjects();
  updateUnitFormulaSummary();
  updateConverterTable();
  updateCalculatorResult();
  drawCanvas();
}

function renderLayersAndQuickJumps() {
  const layersWrap = $('layersListWrap');
  const layersList = $('layersList');
  const topFilter = $('topLayerFilter');
  const searchSel = $('searchLayerSelect');
  const quickChips = $('quickJumpChips');

  const allLayers = state.sheets.flatMap((s) => s.layers || []);
  $('mapSheetCount').textContent = String(state.sheets.length);
  $('layerCount').textContent = String(allLayers.length);

  topFilter.innerHTML = `<option value="all">${t(state.lang, 'allLayers')}</option>`;
  searchSel.innerHTML = `<option value="all">${t(state.lang, 'allLayers')}</option>`;
  allLayers.forEach((l) => {
    topFilter.add(new Option(l.name, l.id));
    searchSel.add(new Option(l.name, l.id));
  });
  topFilter.value = state.layerFilter;
  searchSel.value = state.layerFilter;

  layersWrap.hidden = allLayers.length === 0;
  layersList.innerHTML = '';
  allLayers.forEach((l) => {
    const row = document.createElement('div');
    row.className = 'layer-row';
    const left = document.createElement('label');
    left.className = 'check-label';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = l.visible !== false;
    cb.addEventListener('change', () => { l.visible = cb.checked; drawCanvas(); });
    const dot = document.createElement('span');
    dot.className = 'layer-dot';
    dot.style.background = l.color;
    const nm = document.createElement('span');
    nm.textContent = l.name;
    left.append(cb, dot, nm);
    const tag = document.createElement('span');
    tag.className = 'muted';
    tag.style.fontSize = '10.5px';
    const ownerSheet = state.sheets.find((s) => (s.layers || []).includes(l));
    tag.textContent = ownerSheet?.source === 'saved-offline' ? 'Offline' : t(state.lang, 'asASheet');
    row.append(left, tag);
    layersList.appendChild(row);
  });

  const labels = [];
  for (const vp of getAllVectorPlots()) labels.push(vp.name);
  for (const s of state.sheets) {
    for (const d of s.detectedLabels || []) {
      if (!labels.includes(d.label)) labels.push(d.label);
    }
  }
  quickChips.innerHTML = '';
  labels.slice(0, 10).forEach((lbl) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jump-chip';
    b.textContent = lbl;
    b.addEventListener('click', () => findPlotByQuery(lbl));
    quickChips.appendChild(b);
  });
  $('quickJumpsWrap').hidden = labels.length === 0;
}

function buildPlotCardEl(p, ftPerPx) {
  const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
  const perimFt = polygonPerimeterPx(p.pts) * ftPerPx;
  const isChecked = state.checkedPlotIds.includes(p.id);

  const card = document.createElement('div');
  card.className = `plot-card${p.id === state.selectedPlotId ? ' selected' : ''}`;
  card.addEventListener('click', () => {
    state.selectedPlotId = p.id;
    state.divisionPreview = null;
    renderAll();
  });

  const top = document.createElement('div');
  top.className = 'plot-card-top';
  const left = document.createElement('div');
  left.className = 'plot-card-name';

  const checkWrap = document.createElement('span');
  checkWrap.className = 'plot-check-swatch';
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = isChecked;
  cb.title = `Select ${p.name}`;
  cb.addEventListener('click', (ev) => ev.stopPropagation());
  cb.addEventListener('change', () => {
    if (cb.checked) {
      if (!state.checkedPlotIds.includes(p.id)) state.checkedPlotIds.push(p.id);
    } else {
      state.checkedPlotIds = state.checkedPlotIds.filter((x) => x !== p.id);
    }
    updateBatchBar();
  });

  const colorPick = document.createElement('input');
  colorPick.type = 'color';
  colorPick.value = plotColors(p, '#007a63', state.classificationToolsEnabled).stroke;
  colorPick.className = 'plot-color-picker';
  colorPick.title = t(state.lang, 'manualPlotColor');
  colorPick.setAttribute('aria-label', `${t(state.lang, 'manualPlotColor')} · ${p.name}`);
  colorPick.disabled = usesClassificationColor(p, state.classificationToolsEnabled);
  colorPick.addEventListener('focus', () => pushUndo());
  colorPick.addEventListener('click', (ev) => ev.stopPropagation());
  colorPick.addEventListener('input', () => {
    p.color = colorPick.value;
    p.colorMode = 'manual';
    p.classificationColorOptIn = false;
    colorModeSel.value = 'manual';
    colorPick.disabled = false;
    drawCanvas();
  });
  colorPick.addEventListener('change', () => persistProject());

  checkWrap.append(cb, colorPick);
  left.append(checkWrap, document.createTextNode(`${p.locked ? '🔒 ' : ''}${p.name}`));

  const areaEl = document.createElement('span');
  areaEl.className = 'plot-card-area';
  areaEl.textContent = formatArea(sqft, state.units.areaUnit, state.units, state.lang);
  top.append(left, areaEl);

  const meta = document.createElement('div');
  meta.className = 'plot-card-meta';
  const bkd = formatCompoundBKD(sqft, state.units).bkd;
  meta.textContent = `${p.pts.length} ${t(state.lang, 'sidesWord')} · ${formatLength(perimFt, state.units.lengthUnit, state.units, state.lang)} · ${t(state.lang, 'bkdShort')} ${bkd}`;

  const classification = document.createElement('div');
  classification.className = 'plot-classification-row';
  const landSel = document.createElement('select');
  landSel.className = 'select-xs plot-class-select';
  landSel.title = t(state.lang, 'landClass');
  landSel.setAttribute('aria-label', `${t(state.lang, 'landClass')} · ${p.name}`);
  LAND_CLASSES.forEach(({ value, key }) => landSel.add(new Option(t(state.lang, key), value)));
  landSel.value = p.landClass || 'unclassified';

  const featureSel = document.createElement('select');
  featureSel.className = 'select-xs plot-class-select';
  featureSel.title = t(state.lang, 'mapFeature');
  featureSel.setAttribute('aria-label', `${t(state.lang, 'mapFeature')} · ${p.name}`);
  FEATURE_CLASSES.forEach(({ value, key }) => featureSel.add(new Option(t(state.lang, key), value)));
  featureSel.value = p.featureClass || 'unclassified';

  const colorModeSel = document.createElement('select');
  colorModeSel.className = 'select-xs plot-class-mode';
  colorModeSel.title = t(state.lang, 'plotColorMode');
  colorModeSel.setAttribute('aria-label', `${t(state.lang, 'plotColorMode')} · ${p.name}`);
  colorModeSel.add(new Option(t(state.lang, 'manualColor'), 'manual'));
  const classModeOption = new Option(t(state.lang, 'classificationColor'), 'classification');
  classModeOption.disabled = !(p.landClass || p.featureClass);
  colorModeSel.add(classModeOption);
  colorModeSel.value = usesClassificationColor(p, state.classificationToolsEnabled) ? 'classification' : 'manual';

  const applyClassChange = () => {
    pushUndo();
    p.landClass = landSel.value === 'unclassified' ? '' : landSel.value;
    p.landClassSource = p.landClass ? 'manual' : '';
    p.featureClass = featureSel.value === 'unclassified' ? '' : featureSel.value;
    p.featureClassSource = p.featureClass ? 'manual' : '';
    const hasClass = !!(p.landClass || p.featureClass);
    p.classificationColorOptIn = hasClass && p.classificationColorOptIn === true;
    p.colorMode = p.classificationColorOptIn ? 'classification' : 'manual';
    colorModeSel.value = p.colorMode;
    colorPick.disabled = usesClassificationColor(p, state.classificationToolsEnabled);
    persistProject();
    renderAll();
  };
  [landSel, featureSel].forEach((select) => {
    select.addEventListener('click', (ev) => ev.stopPropagation());
    select.addEventListener('change', applyClassChange);
  });
  colorModeSel.addEventListener('click', (ev) => ev.stopPropagation());
  colorModeSel.addEventListener('change', () => {
    pushUndo();
    p.colorMode = colorModeSel.value;
    p.classificationColorOptIn = p.colorMode === 'classification';
    colorPick.disabled = usesClassificationColor(p, state.classificationToolsEnabled);
    persistProject();
    renderAll();
  });
  classification.append(landSel, featureSel, colorModeSel);

  const actions = document.createElement('div');
  actions.className = 'plot-card-actions';
  const mkBtn = (label, fn) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'plot-action-btn';
    btn.textContent = label;
    btn.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); });
    return btn;
  };
  actions.append(
    mkBtn(t(state.lang, 'focus'), () => {
      if (isMobileLayout()) setMobileView('map');
      requestAnimationFrame(() => focusOnPolygon(p.pts));
    }),
    mkBtn('✎', () => {
      const next = prompt('Plot name:', p.name);
      if (next && next.trim()) { pushUndo(); p.name = next.trim(); persistProject(); renderAll(); }
    }),
    mkBtn(p.locked ? '🔓' : '🔒', () => {
      pushUndo(); p.locked = !p.locked; persistProject(); renderAll();
    }),
    mkBtn('PNG', () => exportPlotCardPng(p, state)),
    mkBtn('×', () => {
      pushUndo();
      state.plots = state.plots.filter((x) => x.id !== p.id);
      state.checkedPlotIds = state.checkedPlotIds.filter((x) => x !== p.id);
      if (state.selectedPlotId === p.id) state.selectedPlotId = null;
      persistProject();
      renderAll();
      showToast(t(state.lang, 'plotDeleted'));
    }),
  );
  const statusSel = document.createElement('select');
  statusSel.className = 'select-xs plot-status-select';
  statusSel.title = 'Plot status';
  ['unreviewed', 'unchanged', 'modified', 'new', 'split', 'merged', 'needs verification', 'completed'].forEach((st) => {
    statusSel.add(new Option(st, st));
  });
  statusSel.value = p.status || 'unreviewed';
  statusSel.addEventListener('click', (ev) => ev.stopPropagation());
  statusSel.addEventListener('change', () => {
    p.status = statusSel.value;
    persistProject();
  });
  actions.append(statusSel);

  card.append(top, meta);
  if (state.classificationToolsEnabled) card.append(classification);
  card.append(actions);
  return card;
}

function updateBatchBar() {
  const n = state.checkedPlotIds.length;
  $('batchActionsBar').hidden = state.plots.length === 0;
  $('mergeSelectedBtn').disabled = n < 2;
  $('mergeSelectedBtn').textContent = n >= 2 ? `${t(state.lang, 'mergeSelected')} (${n})` : t(state.lang, 'mergeSelected');
  $('checkOverlapBtn').disabled = n < 2;
  $('openBlankSelectedBtn').disabled = n < 1;
  $('openBlankSelectedBtn').textContent = n >= 1 ? `${t(state.lang, 'openBlankPage')} (${n})` : t(state.lang, 'openBlankPage');
  $('hideOverlapBtn').hidden = !state.overlapPoly;
}

function renderPlotsList() {
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const totalSqFt = state.plots.reduce((s, p) => s + polygonAreaPx(p.pts) * ftPerPx * ftPerPx, 0);

  $('tabPlotsBadge').textContent = String(state.plots.length);
  const mobBadge = $('mobilePlotsBadge');
  if (mobBadge) mobBadge.textContent = String(state.plots.length);
  $('plotsOnMapCount').textContent = String(state.plots.length);
  const epbCnt = $('epbPlotsCountBtn');
  if (epbCnt) epbCnt.textContent = `Plots (${state.plots.length})`;
  $('clearAllPlotsBtn').hidden = state.plots.length === 0;
  $('workedPlotsCountVal').textContent = String(state.plots.length);
  $('totalWorkedAreaVal').textContent =
    state.plots.length > 0 ? formatArea(totalSqFt, state.units.areaUnit, state.units, state.lang) : '—';

  renderClassificationLegend();

  const progWrap = $('maujaProgressWrap');
  if (state.maujaTargetSqFt && state.maujaTargetSqFt > 0) {
    progWrap.hidden = false;
    const pct = Math.min(100, (totalSqFt / state.maujaTargetSqFt) * 100);
    $('maujaProgressFill').style.width = `${pct.toFixed(1)}%`;
    $('maujaProgressCaption').textContent = `${pct.toFixed(1)}% of ${formatArea(state.maujaTargetSqFt, state.units.areaUnit, state.units, state.lang)}`;
  } else {
    progWrap.hidden = true;
  }

  // TOTAL summary card (Naapi style)
  const totalCard = $('totalSummaryCard');
  totalCard.hidden = state.plots.length === 0;
  if (state.plots.length > 0) {
    $('totalSummaryMain').textContent = formatArea(totalSqFt, state.units.areaUnit, state.units, state.lang);
    $('totalSummarySub').textContent = `${formatArea(totalSqFt, 'katha', state.units, state.lang)} · ${formatArea(totalSqFt, 'sqft', state.units, state.lang)}`;
  }

  // Update layer datalist suggestions
  const layerNames = [...new Set(state.plots.map((p) => (p.layer || '').trim()).filter(Boolean))];
  const dl = $('plotLayerSuggestions');
  dl.innerHTML = '';
  layerNames.forEach((ln) => {
    const opt = document.createElement('option');
    opt.value = ln;
    dl.appendChild(opt);
  });

  const list = $('workedPlotsList');
  const q = normalizeDigits($('searchWorkedInput').value || '').trim().toLowerCase();
  const filtered = state.plots.filter((p) => {
    const classTerms = [
      p.landClass && t(state.lang, LAND_CLASSES.find((item) => item.value === p.landClass)?.key || ''),
      p.featureClass && t(state.lang, FEATURE_CLASSES.find((item) => item.value === p.featureClass)?.key || ''),
    ].filter(Boolean).join(' ');
    return !q || `${p.name} ${p.layer || ''} ${classTerms}`.toLowerCase().includes(q);
  });

  if (!filtered.length) {
    list.innerHTML = `<p class="empty-plots-hint">${t(state.lang, 'emptyPlotsHint')}</p>`;
    updateBatchBar();
    return;
  }

  list.innerHTML = '';
  const hasLayers = filtered.some((p) => (p.layer || '').trim() !== '');

  if (hasLayers) {
    // Naapi-style layer grouping
    const groups = new Map();
    for (const p of filtered) {
      const key = (p.layer || '').trim() || t(state.lang, 'noLayer');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    for (const [gName, gPlots] of groups.entries()) {
      const box = document.createElement('div');
      box.className = 'layer-group-card';
      const head = document.createElement('div');
      head.className = 'layer-group-head';
      const lbl = document.createElement('label');
      lbl.className = 'check-label';
      const gcb = document.createElement('input');
      gcb.type = 'checkbox';
      gcb.checked = gPlots.every((gp) => state.checkedPlotIds.includes(gp.id));
      gcb.addEventListener('change', () => {
        if (gcb.checked) {
          gPlots.forEach((gp) => {
            if (!state.checkedPlotIds.includes(gp.id)) state.checkedPlotIds.push(gp.id);
          });
        } else {
          const ids = new Set(gPlots.map((gp) => gp.id));
          state.checkedPlotIds = state.checkedPlotIds.filter((id) => !ids.has(id));
        }
        renderPlotsList();
      });
      lbl.append(gcb, document.createTextNode(gName));
      const cnt = document.createElement('span');
      cnt.className = 'muted';
      cnt.textContent = String(gPlots.length);
      head.append(lbl, cnt);

      const items = document.createElement('div');
      items.className = 'layer-group-items';
      gPlots.forEach((gp) => items.appendChild(buildPlotCardEl(gp, ftPerPx)));
      box.append(head, items);
      list.appendChild(box);
    }
  } else {
    filtered.forEach((p) => list.appendChild(buildPlotCardEl(p, ftPerPx)));
  }

  updateBatchBar();
}

function renderClassificationLegend() {
  const legend = $('classificationLegend');
  const notice = $('classificationNotice');
  if (!legend) return;
  legend.replaceChildren();
  const entries = [];
  const classified = state.plots.filter((p) => usesClassificationColor(p, state.classificationToolsEnabled));
  const landValues = new Set(classified.map((p) => p.landClass).filter(Boolean));
  const featureValues = new Set(classified.map((p) => p.featureClass).filter(Boolean));
  LAND_CLASSES.filter(({ value }) => value !== 'unclassified' && landValues.has(value)).forEach(({ value, key }) => {
    entries.push({ label: t(state.lang, key), color: LAND_CLASS_COLORS[value], prefix: t(state.lang, 'landClass') });
  });
  FEATURE_CLASSES.filter(({ value }) => value !== 'unclassified' && featureValues.has(value)).forEach(({ value, key }) => {
    entries.push({ label: t(state.lang, key), color: FEATURE_CLASS_COLORS[value], prefix: t(state.lang, 'mapFeature') });
  });
  legend.hidden = entries.length === 0;
  if (notice) notice.hidden = !state.classificationToolsEnabled || state.plots.length === 0;
  entries.forEach(({ label, color, prefix }) => {
    const item = document.createElement('span');
    item.className = 'classification-legend-item';
    const swatch = document.createElement('i');
    swatch.className = 'classification-legend-swatch';
    swatch.style.backgroundColor = color;
    const text = document.createElement('span');
    text.textContent = `${prefix}: ${label}`;
    item.append(swatch, text);
    legend.appendChild(item);
  });
}

function renderAreaReportTab() {
  const plot = state.plots.find((p) => p.id === state.selectedPlotId);
  $('areaReportEmpty').hidden = Boolean(plot);
  $('areaReportContent').hidden = !plot;
  const areaMetaEl = $('mobileAreaSecMeta');
  if (!plot) {
    if (areaMetaEl) areaMetaEl.textContent = '—';
    return;
  }

  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const areaPx = polygonAreaPx(plot.pts);
  const sqft = areaPx * ftPerPx * ftPerPx;
  const sqm = sqFtToArea(sqft, 'sqm', state.units);
  const bkd = formatCompoundBKD(sqft, state.units);

  const heroVal = formatArea(sqft, state.units.areaUnit, state.units, state.lang);
  $('areaHeroVal').textContent = heroVal;
  if (areaMetaEl) areaMetaEl.textContent = `${plot.name} · ${heroVal}`;
  $('areaHeroSub').textContent = `${bkd.kd.replace(' · ', ' katha ')} dhur · ${formatArea(sqft, 'sqft', state.units, state.lang)}`;

  if (document.activeElement !== $('areaPlotNameInput')) $('areaPlotNameInput').value = plot.name;
  if (document.activeElement !== $('areaPlotLayerInput')) $('areaPlotLayerInput').value = plot.layer || '';

  let html = AREA_UNITS.map((u) => {
    const v = sqFtToArea(sqft, u.id, state.units);
    return `<tr><td>${state.lang === 'hi' ? u.labelHi : u.label}</td><td>${formatAreaNumber(v, u.id)}</td></tr>`;
  }).join('');
  html += `<tr class="compound"><td>${t(state.lang, 'compoundBkd')}</td><td>${bkd.bkd}</td></tr>`;
  html += `<tr class="compound"><td>${t(state.lang, 'compoundKd')}</td><td>${bkd.kd}</td></tr>`;
  $('areaReportConvTable').innerHTML = html;

  $('areaSourceBadge').textContent = `✓ Traced polygon · 1:${state.scaleDenom} · ${plot.pts.length} corners`;

  const mPerPx = ftPerPx * 0.3048;
  $('howCalcSteps').innerHTML = `
    <div style="font-size:11.5px;line-height:1.5;">
      <strong>1. Shoelace area:</strong> ${areaPx.toFixed(1)} px²<br>
      <strong>2. Map scale:</strong> ${mPerPx.toFixed(4)} m/px → ${sqm.toFixed(2)} sq m<br>
      <strong>3. Unit convert:</strong> ${formatArea(sqft, state.units.areaUnit, state.units, state.lang)} (${sqft.toFixed(1)} sq ft)
    </div>`;
}

function renderSurveyTab() {
  const plot = state.plots.find((p) => p.id === state.selectedPlotId);
  $('surveyEmpty').hidden = Boolean(plot);
  $('surveyContent').hidden = !plot;
  if (!plot) return;

  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const angles = cornerAnglesDeg(plot.pts);
  $('cornersCountMeta').textContent = String(plot.pts.length);

  let rowsHtml = '';
  for (let i = 0; i < plot.pts.length; i++) {
    const a = plot.pts[i];
    const b = plot.pts[(i + 1) % plot.pts.length];
    const lenFt = dist(a, b) * ftPerPx;
    const ang = angles[i] != null ? `${angles[i].toFixed(1)}°` : '—';
    rowsHtml += `<tr><td>P${i + 1}–P${((i + 1) % plot.pts.length) + 1}</td><td>${formatLength(lenFt, state.units.lengthUnit, state.units, state.lang)} · ${ang}</td></tr>`;
  }
  $('cornersSidesTable').innerHTML = rowsHtml;
  const perimFt = polygonPerimeterPx(plot.pts) * ftPerPx;
  $('perimeterSummaryLine').textContent = `Perimeter: ${formatLength(perimFt, state.units.lengthUnit, state.units, state.lang)}`;

  // Geometry checks (Shoelace, Triangles, Kanghi/Offsets cross-check)
  const shoelaceSqFt = polygonAreaPx(plot.pts) * ftPerPx * ftPerPx;
  const triSqFt = triangulationAreaPx(plot.pts, 0) * ftPerPx * ftPerPx;
  const decS = formatAreaNumber(sqFtToArea(shoelaceSqFt, 'decimal', state.units), 'decimal');
  const decT = formatAreaNumber(sqFtToArea(triSqFt, 'decimal', state.units), 'decimal');
  const diff = Math.abs(shoelaceSqFt - triSqFt);
  $('geometryChecksBody').innerHTML = `
    <div class="check-grid">
      <div class="check-stat">Shoelace<strong>${decS} dec</strong></div>
      <div class="check-stat">Triangles<strong>${decT} dec</strong></div>
      <div class="check-stat">Sq Ft<strong>${shoelaceSqFt.toFixed(1)}</strong></div>
      <div class="check-stat">Variance<strong>${diff < 0.01 ? '0.00 ✓' : diff.toFixed(2)}</strong></div>
    </div>`;

  if (document.activeElement !== $('plotNotesInput')) $('plotNotesInput').value = plot.notes || '';

  // Division preview table
  const prevBox = $('divisionPreviewBox');
  const clearBtn = $('clearPreviewBtn');
  if (state.divisionPreview && state.divisionPreview.length >= 2) {
    prevBox.hidden = false;
    clearBtn.hidden = false;
    $('divisionPiecesTable').innerHTML = state.divisionPreview
      .map((pts, i) => {
        const sqft = polygonAreaPx(pts) * ftPerPx * ftPerPx;
        const lbl = state.divisionLabels && state.divisionLabels[i] ? state.divisionLabels[i] : `Piece ${i + 1}`;
        return `<tr><td>${lbl}</td><td>${formatArea(sqft, state.units.areaUnit, state.units, state.lang)} · ${sqft.toFixed(0)} sq ft</td></tr>`;
      })
      .join('');
  } else {
    prevBox.hidden = true;
    clearBtn.hidden = true;
  }
}

function formatSavedTimeShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

function updateNetworkStatusBadge() {
  const el = $('netStatusBadge');
  if (!el) return;
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  el.textContent = online ? 'Online' : 'Offline';
  el.classList.toggle('is-offline', !online);
  el.title = online
    ? 'Internet connected — live map retrieval available when supported.'
    : 'Offline — only previously saved map sheets can be opened.';
}

function getCurrentSaveableSheet() {
  if (!state.mapLoaded || !state.sheets.length) return null;
  for (let i = state.sheets.length - 1; i >= 0; i--) {
    const sh = state.sheets[i];
    if (sh && (sh.fileId || sh.dataUrl)) return sh;
  }
  return null;
}

function syncSaveCurrentSheetButton() {
  const btn = $('saveCurrentSheetOfflineBtn');
  if (!btn) return;
  const sh = getCurrentSaveableSheet();
  btn.disabled = !sh;
  btn.title = sh
    ? 'Save this map sheet permanently in your browser for offline reopening'
    : 'Load a PDF or image map sheet first (sample/blank sheets cannot be saved as files).';
}

function dataUrlToBlob(dataUrl) {
  try {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(parts[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function formatSavedDateFull(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

function setSavedSheetsWarning(msg = '') {
  state.savedSheetsWarn = msg;
  const el = $('savedSheetsStorageWarn');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg;
}

async function refreshSavedSheets() {
  try {
    state.savedSheets = await listSavedMapSheets();
  } catch {
    state.savedSheets = [];
    setSavedSheetsWarning('Could not read saved sheets from device storage.');
  }
  renderSavedSheets();
}

function renderSavedSheets() {
  const countEl = $('savedSheetsCountMeta');
  const listEl = $('savedSheetsList');
  const storageEl = $('savedSheetsStorageText');
  const barEl = $('savedSheetsBarFill');
  if (!listEl) return;

  const sheets = state.savedSheets || [];
  if (countEl) countEl.textContent = String(sheets.length);

  const offlineBytes = sheets.reduce((sum, s) => sum + (Number(s.sizeBytes) || 0), 0);
  if (storageEl) storageEl.textContent = `Offline sheets: ${formatBytesLabel(offlineBytes)} (${sheets.length} saved)`;

  void estimateStorageDetails().then((details) => {
    const pctStr = details.quota > 0
      ? ` · ${details.pct > 0 && details.pct < 0.1 ? '<0.1%' : `${details.pct.toFixed(1)}%`} of ${formatBytesLabel(details.quota)}`
      : '';
    if (storageEl) storageEl.textContent = `Offline sheets: ${formatBytesLabel(offlineBytes)}${pctStr}`;
    if (barEl) barEl.style.width = `${details.quota > 0 ? Math.max(offlineBytes > 0 ? 2 : 0, Math.min(100, details.pct)) : 0}%`;
    if (details.quota > 0 && details.pct >= 85 && !state.savedSheetsWarn) {
      setSavedSheetsWarning(`Device storage is ${details.pct.toFixed(0)}% full. Delete unused saved sheets to free space.`);
    }
  });

  listEl.innerHTML = '';
  if (!sheets.length) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.style.fontSize = '11.5px';
    empty.textContent = 'No offline sheets saved yet. Open a PDF or image and click "Save current sheet offline".';
    listEl.appendChild(empty);
    return;
  }

  for (const s of sheets) {
    const card = document.createElement('div');
    card.className = 'saved-sheet-card';

    const top = document.createElement('div');
    top.className = 'saved-sheet-top';
    const title = document.createElement('strong');
    title.className = 'saved-sheet-title';
    title.textContent = s.name || s.fileName || 'Saved sheet';
    title.title = s.name || s.fileName || 'Saved sheet';
    const badge = document.createElement('span');
    badge.className = 'sheet-badge sheet-badge-offline';
    badge.textContent = 'Offline';
    top.append(title, badge);

    const metaParts = [];
    if (s.district) metaParts.push(`Dist: ${s.district}`);
    if (s.subdivision) metaParts.push(`Subdiv: ${s.subdivision}`);
    if (s.circle) metaParts.push(`Circle: ${s.circle}`);
    if (s.mauza) metaParts.push(`Mauza: ${s.mauza}`);
    if (s.sheetNo) metaParts.push(`Sheet: ${s.sheetNo}`);
    if (s.sizeBytes) metaParts.push(formatBytesLabel(s.sizeBytes));
    const dateStr = formatSavedDateFull(s.downloadedAt);
    if (dateStr) metaParts.push(dateStr);

    const meta = document.createElement('div');
    meta.className = 'saved-sheet-meta';
    meta.textContent = metaParts.join(' · ') || 'Saved offline on this device';

    const actions = document.createElement('div');
    actions.className = 'saved-sheet-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'plot-action-btn';
    openBtn.textContent = 'Open';
    openBtn.addEventListener('click', () => { void openSavedSheetById(s.id); });

    const renBtn = document.createElement('button');
    renBtn.type = 'button';
    renBtn.className = 'plot-action-btn';
    renBtn.textContent = 'Rename';
    renBtn.addEventListener('click', async () => {
      const next = prompt('Rename saved sheet:', s.name || '');
      if (next === null) return;
      const res = await renameSavedMapSheet(s.id, next);
      if (!res.ok) {
        setSavedSheetsWarning(res.message || 'Could not rename saved sheet.');
        showToast(res.message || 'Could not rename saved sheet.');
        return;
      }
      setSavedSheetsWarning('');
      await refreshSavedSheets();
      showToast(`Renamed to "${res.record.name}".`);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'plot-action-btn';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      if (!confirm(`Delete offline copy "${s.name}" from this device?`)) return;
      await deleteSavedMapSheet(s.id);
      setSavedSheetsWarning('');
      await refreshSavedSheets();
      showToast(`Deleted "${s.name}".`);
    });

    actions.append(openBtn, renBtn, delBtn);
    card.append(top, meta, actions);
    listEl.appendChild(card);
  }
}

async function openSaveSheetDialog() {
  const sh = getCurrentSaveableSheet();
  if (!sh) {
    showToast('Load a PDF or image map sheet first.');
    return;
  }
  const m = sh.sheetMeta || {};
  $('ssNameInput').value = sh.name || 'Map sheet';
  $('ssDistrictInput').value = m.district || '';
  $('ssSubdivisionInput').value = m.subdivision || '';
  $('ssCircleInput').value = m.circle || m.anchal || '';
  $('ssMauzaInput').value = m.mauza || '';
  $('ssSheetNoInput').value = m.sheetNo || '';
  $('ssFileSizeText').textContent = 'Checking…';
  $('ssDuplicateWarn').hidden = true;
  $('ssOpenDupBtn').hidden = true;
  state.pendingSaveDuplicateId = null;

  const dialog = $('saveSheetDialog');
  dialog.showModal();

  let fileSize = 0;
  let fp = sh.fingerprint || '';
  if (sh.fileId) {
    const rec = await loadStoredFile(sh.fileId);
    if (rec && rec.blob) {
      fileSize = Number(rec.blob.size) || 0;
      if (!fp) fp = await computeBlobFingerprint(rec.blob, rec.name || sh.name);
    }
  } else if (sh.dataUrl) {
    const b = dataUrlToBlob(sh.dataUrl);
    if (b) {
      fileSize = b.size;
      if (!fp) fp = await computeBlobFingerprint(b, sh.name);
    }
  }
  if (fp) sh.fingerprint = fp;
  $('ssFileSizeText').textContent = fileSize ? formatBytesLabel(fileSize) : 'Unknown size';

  const dup = findDuplicateSavedSheet(state.savedSheets, {
    fingerprint: fp,
    identityKey: buildSavedSheetIdentityKey({
      district: $('ssDistrictInput').value,
      subdivision: $('ssSubdivisionInput').value,
      circle: $('ssCircleInput').value,
      mauza: $('ssMauzaInput').value,
      sheetNo: $('ssSheetNoInput').value,
    }),
  });
  if (dup) {
    state.pendingSaveDuplicateId = dup.id;
    $('ssDuplicateWarn').textContent = `Duplicate detected: this sheet matches already-saved offline copy "${dup.name}". Saving again is blocked to avoid duplicate storage.`;
    $('ssDuplicateWarn').hidden = false;
    $('ssOpenDupBtn').hidden = false;
  }
}

async function confirmSaveCurrentSheetOffline() {
  const sh = getCurrentSaveableSheet();
  if (!sh) return;
  const meta = {
    name: $('ssNameInput').value.trim() || sh.name || 'Map sheet',
    district: $('ssDistrictInput').value.trim(),
    subdivision: $('ssSubdivisionInput').value.trim(),
    circle: $('ssCircleInput').value.trim(),
    mauza: $('ssMauzaInput').value.trim(),
    sheetNo: $('ssSheetNoInput').value.trim(),
    thanaNo: sh.sheetMeta?.thanaNo || '',
  };

  let fallbackBlob = null;
  if (!sh.fileId && sh.dataUrl) {
    fallbackBlob = dataUrlToBlob(sh.dataUrl);
  }

  const res = await saveMapSheetOffline({
    blob: fallbackBlob,
    existingFileId: sh.fileId || '',
    fileName: sh.name || 'map.pdf',
    mimeType: fallbackBlob?.type || (sh.kind === 'image' ? 'image/png' : 'application/pdf'),
    meta,
    fingerprint: sh.fingerprint || '',
  });

  if (res.duplicate && res.existing) {
    state.pendingSaveDuplicateId = res.existing.id;
    $('ssDuplicateWarn').textContent = `Already saved offline as "${res.existing.name}". Duplicate save prevented.`;
    $('ssDuplicateWarn').hidden = false;
    $('ssOpenDupBtn').hidden = false;
    showToast(res.message);
    return;
  }
  if (!res.ok) {
    setSavedSheetsWarning(res.message || 'Could not save sheet offline.');
    $('ssDuplicateWarn').textContent = res.message || 'Could not save sheet offline.';
    $('ssDuplicateWarn').hidden = false;
    showToast(res.message || 'Could not save sheet offline.');
    return;
  }

  setSavedSheetsWarning('');
  sh.fileId = res.record.fileId;
  sh.fingerprint = res.record.fingerprint;
  sh.source = 'saved-offline';
  $('saveSheetDialog').close();
  await refreshSavedSheets();
  $('savedSheetsAccordion').open = true;
  showToast(`Saved offline: "${res.record.name}".`);
}

async function openSavedSheetById(id) {
  showToast('Opening saved offline sheet…');
  const res = await loadSavedMapSheetRecord(id);
  if (!res.ok) {
    setSavedSheetsWarning(res.message || 'Could not open saved sheet.');
    showToast(res.message || 'Could not open saved sheet.');
    return;
  }
  try {
    const file = new File([res.blob], res.fileName || res.record.fileName || 'saved-sheet.pdf', {
      type: res.mimeType || 'application/pdf',
    });
    const sheet = await loadFileAsSheet(file);
    sheet.fileId = res.record.fileId;
    sheet.fingerprint = res.record.fingerprint;
    sheet.source = 'saved-offline';
    sheet.sheetMeta = {
      ...(sheet.sheetMeta || {}),
      district: res.record.district || sheet.sheetMeta?.district || '',
      subdivision: res.record.subdivision || sheet.sheetMeta?.subdivision || '',
      circle: res.record.circle || sheet.sheetMeta?.circle || '',
      anchal: res.record.circle || sheet.sheetMeta?.anchal || '',
      mauza: res.record.mauza || sheet.sheetMeta?.mauza || '',
      sheetNo: res.record.sheetNo || sheet.sheetMeta?.sheetNo || '',
      thanaNo: res.record.thanaNo || sheet.sheetMeta?.thanaNo || '',
    };
    activateMap(sheet, res.record.name || res.fileName, 3960, false);
    persistProject(true);
    syncSaveCurrentSheetButton();
    setSavedSheetsWarning('');
    if (isMobileLayout()) setMobileView('map');
    showToast(`Opened offline sheet: "${res.record.name}".`);
  } catch (err) {
    const msg = `Could not decode saved sheet "${res.record.name}" — the file may be corrupted (${err?.message || 'decode error'}).`;
    setSavedSheetsWarning(msg);
    showToast(msg);
  }
}

function renderRecentProjects() {
  $('recentCountMeta').textContent = String(state.recentProjects.length);
  $('storageMetaText').textContent = `Storage: ${estimateStorageLabel()} saved locally`;
  void estimateStorageDetails().then((details) => {
    const el = $('storageMetaText');
    const bar = $('storageBarFill');
    if (el) el.textContent = `${details.label} · PDFs kept across tabs`;
    if (bar) bar.style.width = `${details.quota > 0 ? Math.max(2, Math.min(100, details.pct)) : 0}%`;
  });
  const list = $('recentProjectsList');
  list.innerHTML = '';
  if (!state.recentProjects.length) {
    list.innerHTML = '<div class="muted" style="font-size:11.5px;">No saved projects yet.</div>';
    return;
  }
  for (const r of state.recentProjects) {
    const item = document.createElement('div');
    item.className = 'recent-item';

    if (r.thumbnail) {
      const img = document.createElement('img');
      img.className = 'recent-thumb';
      img.src = r.thumbnail;
      img.alt = '';
      item.append(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'recent-thumb-empty';
      ph.textContent = 'PDF';
      item.append(ph);
    }

    const info = document.createElement('div');
    info.className = 'recent-item-body';
    const title = document.createElement('strong');
    title.className = 'recent-item-title';
    title.textContent = r.name || 'Untitled project';
    title.title = r.name || 'Untitled project';
    const meta = document.createElement('div');
    meta.className = 'recent-item-meta';
    const when = formatSavedTimeShort(r.savedAt);
    meta.textContent = `${r.plotCount || 0} plots · 1:${r.scaleDenom || 3960}${when ? ` · ${when}` : ''}`;
    info.append(title, meta);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'plot-action-btn';
    del.textContent = '×';
    del.title = 'Delete saved project';
    del.addEventListener('click', (ev) => {
      ev.stopPropagation();
      state.recentProjects = deleteRecentProject(r.id);
      renderRecentProjects();
    });
    item.append(info, del);
    item.addEventListener('click', async () => {
      const fullSnap = await loadRecentSnapshotIdb(r.id);
      await restoreFromSnapshot(fullSnap || r.snapshot);
      flushPersist();
    });
    list.appendChild(item);
  }
}

function syncOptionsControlsFromState() {
  if ($('showLabelsCheck')) $('showLabelsCheck').checked = Boolean(state.options.labels);
  if ($('showSideLengthsCheck')) $('showSideLengthsCheck').checked = Boolean(state.options.sideLengths);
  if ($('cornerNamesSelect')) $('cornerNamesSelect').value = state.options.cornerNames || 'fade';
  if ($('zoomSpeedRange')) $('zoomSpeedRange').value = state.options.zoomSpeed ?? 1;
  if ($('zoomSpeedLabel')) $('zoomSpeedLabel').textContent = `${Number(state.options.zoomSpeed ?? 1).toFixed(1)}×`;
  if ($('snapModeSelect')) $('snapModeSelect').value = state.options.snap || 'off';
  if ($('epbCadSnapSelect')) $('epbCadSnapSelect').value = state.options.cadSnap || 'off';
  if ($('epbOrthoCheck')) $('epbOrthoCheck').checked = Boolean(state.options.ortho);
  if ($('pointerColorInput')) $('pointerColorInput').value = state.options.pointerColor || '#d95b37';
  if ($('magnifierCheck')) $('magnifierCheck').checked = Boolean(state.options.magnifier);
  if ($('lockCornersCheck')) $('lockCornersCheck').checked = Boolean(state.options.lockCorners);
  if ($('sharedBoundaryCheck')) $('sharedBoundaryCheck').checked = state.options.sharedBoundary !== false;
  if ($('epbPickSelect')) $('epbPickSelect').value = state.options.pickFilter || 'both';
  if ($('epbAutoAlignCheck')) $('epbAutoAlignCheck').checked = Boolean(state.options.autoAlign);
  if ($('overviewCheck')) {
    $('overviewCheck').checked = Boolean(state.options.overview);
    overviewCanvas.hidden = !state.options.overview;
  }
}

function drawDataUrlOrBlobToSheet(sheet, src, revokeAfter = false) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      sheet.canvas = c;
      sheet.width = sheet.width || img.naturalWidth;
      sheet.height = sheet.height || img.naturalHeight;
      if (revokeAfter) URL.revokeObjectURL(src);
      resolve(true);
    };
    img.onerror = () => {
      if (revokeAfter) URL.revokeObjectURL(src);
      resolve(false);
    };
    img.src = src;
  });
}

async function hydrateSheetFromStorage(s) {
  const sheet = { ...s };
  const needsPdfRebuild =
    (sheet.kind === 'canvas' || (sheet.kind === 'vector-pdf' && (!sheet.layers || sheet.layers.every((l) => !l.plots || l.plots.length === 0)))) &&
    sheet.fileId;

  if (needsPdfRebuild) {
    const rec = await loadStoredFile(sheet.fileId);
    if (rec && rec.blob) {
      try {
        const file = new File([rec.blob], rec.name || sheet.name || 'map.pdf', { type: rec.type || 'application/pdf' });
        const rebuilt = await loadFileAsSheet(file);
        return {
          ...rebuilt,
          ...sheet,
          canvas: rebuilt.canvas,
          width: sheet.width || rebuilt.width,
          height: sheet.height || rebuilt.height,
          detectedLabels: sheet.detectedLabels?.length ? sheet.detectedLabels : rebuilt.detectedLabels,
          layers: sheet.layers?.some((l) => l.plots?.length) ? sheet.layers : rebuilt.layers,
          customTexts: sheet.customTexts || [],
        };
      } catch {
        // Fallback below
      }
    }
  }

  if (sheet.kind === 'image') {
    if (sheet.fileId) {
      const rec = await loadStoredFile(sheet.fileId);
      if (rec && rec.blob) {
        const objUrl = URL.createObjectURL(rec.blob);
        await drawDataUrlOrBlobToSheet(sheet, objUrl, true);
        return sheet;
      }
    }
    if (sheet.dataUrl) {
      await drawDataUrlOrBlobToSheet(sheet, sheet.dataUrl, false);
    }
  } else if (sheet.kind === 'canvas' && sheet.dataUrl) {
    await drawDataUrlOrBlobToSheet(sheet, sheet.dataUrl, false);
  }
  return sheet;
}

async function restoreFromSnapshot(snap, opts = {}) {
  if (!snap || !(snap.sheets && snap.sheets.length)) return false;
  state.projectId = snap.id || `proj-${Date.now()}`;
  state.projectName = snap.name || 'Restored project';
  state.projectNotes = snap.projectNotes || '';
  $('projectNotesInput').value = state.projectNotes;
  state.scaleDenom = snap.scaleDenom || 3960;
  state.scaleConfirmed = Boolean(snap.scaleConfirmed);
  state.scaleBannerDismissed = Boolean(snap.scaleBannerDismissed);
  state.layerFilter = snap.layerFilter || 'all';
  if (snap.units) state.units = { ...state.units, ...snap.units };
  if (snap.options) {
    state.options = { ...state.options, ...snap.options };
    syncOptionsControlsFromState();
  }
  state.maujaTargetSqFt = snap.maujaTargetSqFt || null;
  state.boundaryLocked = Boolean(snap.boundaryLocked);
  state.maujaBoundary = snap.maujaBoundary || null;
  state.plots = snap.plots || [];
  state.selectedPlotId = snap.selectedPlotId && state.plots.some((p) => p.id === snap.selectedPlotId)
    ? snap.selectedPlotId
    : null;
  state.checkedPlotIds = [];
  state.overlapPoly = null;
  state.divisionPreview = null;
  state.reconciliationNotes = snap.reconciliationNotes || {};

  const hydratedSheets = [];
  for (const s of snap.sheets) {
    hydratedSheets.push(await hydrateSheetFromStorage(s));
  }
  state.sheets = hydratedSheets;
  state.mapLoaded = state.sheets.length > 0;

  if (state.mapLoaded) {
    if (isMobileLayout()) setMobileView('map');
    resizeCanvas();
    if (snap.view && Number.isFinite(snap.view.zoom)) {
      state.view = {
        zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, snap.view.zoom)),
        x: Number.isFinite(snap.view.x) ? snap.view.x : 0,
        y: Number.isFinite(snap.view.y) ? snap.view.y : 0,
        rotation: Number.isFinite(snap.view.rotation) ? snap.view.rotation : 0,
      };
      syncZoomControls();
    } else {
      fitWholeMap();
    }
    const primary = state.sheets[0];
    if (primary?.kind === 'vector-pdf') {
      const totalPolys = (primary.layers || []).reduce((s, l) => s + (l.plots || []).length, 0);
      const meta = primary.metaNote ? ` · ${primary.metaNote}` : '';
      setStatus(`Restored ${primary.name} · ${primary.layers.length} PDF layer(s) · ${totalPolys.toLocaleString('en-IN')} plots${meta}`);
    } else {
      setStatus(`Restored: ${state.projectName}`);
    }
    $('savedBadge').hidden = false;
  }
  renderAll();
  if (!opts.silent) {
    showToast(opts.isAutoRestore ? `Reopened your last PDF: ${state.projectName}` : `Restored: ${state.projectName}`);
  }
  return true;
}

async function hydrateActiveSession() {
  try {
    const active = await loadActiveWorkspace();
    if (active && active.sheets && active.sheets.length) {
      await restoreFromSnapshot(active, { isAutoRestore: true });
    }
  } catch {
    // Non-blocking fallback to welcome screen
  }
}

// ---------- Units & Area Calculator ----------
function updateUnitSelectors() {
  const fillLen = (sel) => {
    const cur = sel.value || state.units.lengthUnit;
    sel.innerHTML = '';
    LENGTH_UNITS.forEach((u) => sel.add(new Option(state.lang === 'hi' ? u.labelHi : u.label, u.id)));
    sel.value = cur;
  };
  const fillArea = (sel, defVal) => {
    const cur = sel.value || defVal || state.units.areaUnit;
    sel.innerHTML = '';
    AREA_UNITS.forEach((u) => sel.add(new Option(state.lang === 'hi' ? u.labelHi : u.label, u.id)));
    sel.value = cur;
  };

  fillLen($('lengthUnitSelect'));
  fillLen($('calcLengthUnitSelect'));
  fillArea($('areaUnitSelect'));
  fillArea($('workedAreaUnitSelect'));
  fillArea($('convUnitSelect'), 'decimal');
  fillArea($('maujaTargetUnitSelect'), 'decimal');
  fillArea($('knownAreaUnitSelect'), 'decimal');

  const kp = $('kathaPresetSelect');
  const curP = kp.value || state.units.presetId;
  kp.innerHTML = '';
  KATHA_PRESETS.forEach((p) => kp.add(new Option(p.label, p.id)));
  kp.value = curP;

  const sh = $('calcShapeSelect');
  const curS = sh.value || 'quad_diag';
  sh.innerHTML = '';
  CALCULATOR_SHAPES.forEach((s) => sh.add(new Option(s.label, s.id)));
  sh.value = curS;
  renderCalcInputs();
  updateUnitFormulaSummary();
}

function updateUnitFormulaSummary() {
  const { sqftPerKatha, dhurPerKatha, laggiHath, lengthUnit, areaUnit } = state.units;
  const dec = (sqftPerKatha / 435.6).toFixed(3);
  const dhurSqFt = (sqftPerKatha / dhurPerKatha).toFixed(2);
  const laggiFt = laggiHath * 1.5;
  $('unitsSummaryMeta').textContent = `${lengthShortLabel(lengthUnit, state.lang)} · ${areaUnitLabel(areaUnit, state.lang)}`;
  $('unitFormulaSummary').textContent =
    `1 katha = ${Number(sqftPerKatha).toLocaleString('en-IN')} sq ft = ${dec} decimal · laggi ${Number(laggiHath).toFixed(2)} hath (${formatFeetInches(laggiFt)}) · 1 dhur = ${dhurSqFt} sq ft`;
}

function renderCalcInputs() {
  const shape = $('calcShapeSelect').value;
  const grid = $('calcInputsGrid');
  const defs = {
    quad_diag: [['n', 'North side'], ['e', 'East side'], ['s', 'South side'], ['w', 'West side'], ['d', 'Diagonal NW–SE']],
    quad_avg: [['n', 'North side'], ['e', 'East side'], ['s', 'South side'], ['w', 'West side']],
    tri_3: [['a', 'Side A'], ['b', 'Side B'], ['c', 'Side C']],
    tri_right: [['b', 'Base'], ['h', 'Height']],
    tri_bh: [['b', 'Base'], ['h', 'Height']],
    square: [['a', 'Side']],
    rect: [['l', 'Length'], ['w', 'Width']],
    trap_legs: [['p1', 'Parallel side 1'], ['p2', 'Parallel side 2'], ['l1', 'Leg 1'], ['l2', 'Leg 2']],
    trap_h: [['p1', 'Parallel side 1'], ['p2', 'Parallel side 2'], ['h', 'Height']],
  };
  grid.innerHTML = '';
  for (const [k, label] of defs[shape] || []) {
    const wrap = document.createElement('div');
    const lb = document.createElement('label');
    lb.className = 'field-label';
    lb.textContent = label;
    const inp = document.createElement('input');
    inp.type = 'number'; inp.step = 'any'; inp.min = '0';
    inp.className = 'text-input calc-dim-input';
    inp.dataset.dim = k;
    inp.addEventListener('input', updateCalculatorResult);
    wrap.append(lb, inp);
    grid.appendChild(wrap);
  }
  updateCalculatorResult();
}

function getCalcValues() {
  const vals = {};
  document.querySelectorAll('.calc-dim-input').forEach((inp) => { vals[inp.dataset.dim] = inp.value; });
  return vals;
}

function updateCalculatorResult() {
  const shape = $('calcShapeSelect').value;
  const unit = $('calcLengthUnitSelect').value || 'ft';
  const res = calculateShape(shape, getCalcValues(), unit, state.units);
  const box = $('calcResultBox');
  const addBtn = $('calcAddToMapBtn');
  if (res.areaSqFt > 0) {
    box.hidden = false;
    const bkd = formatCompoundBKD(res.areaSqFt, state.units).bkd;
    box.innerHTML = `<strong>${formatArea(res.areaSqFt, 'decimal', state.units, state.lang)}</strong> · ${formatArea(res.areaSqFt, 'katha', state.units, state.lang)}<br>${formatArea(res.areaSqFt, 'sqft', state.units, state.lang)} · ${formatArea(res.areaSqFt, 'sqm', state.units, state.lang)} · ${t(state.lang, 'bkdShort')}: ${bkd}`;
    addBtn.disabled = !state.mapLoaded;
  } else {
    box.hidden = true;
    addBtn.disabled = true;
  }
}

function updateConverterTable() {
  const val = parseFloat($('convValueInput').value);
  const unit = $('convUnitSelect').value || 'decimal';
  const tbl = $('convTable');
  if (!Number.isFinite(val)) { tbl.innerHTML = ''; return; }
  const sqft = areaToSqFt(val, unit, state.units);
  const bkd = formatCompoundBKD(sqft, state.units);
  let html = AREA_UNITS.map((u) => {
    const v = sqFtToArea(sqft, u.id, state.units);
    return `<tr><td>${state.lang === 'hi' ? u.labelHi : u.label}</td><td>${formatAreaNumber(v, u.id)}</td></tr>`;
  }).join('');
  html += `<tr class="compound"><td>${t(state.lang, 'compoundBkd')}</td><td>${bkd.bkd}</td></tr>`;
  html += `<tr class="compound"><td>${t(state.lang, 'compoundKd')}</td><td>${bkd.kd}</td></tr>`;
  tbl.innerHTML = html;
}

function insertCalculatorPlot() {
  const shape = $('calcShapeSelect').value;
  const unit = $('calcLengthUnitSelect').value || 'ft';
  const res = calculateShape(shape, getCalcValues(), unit, state.units);
  if (res.areaSqFt <= 0 || res.ptsFt.length < 3) {
    showToast('Enter valid side lengths first.');
    return;
  }
  if (!state.mapLoaded) activateMap(createBlankSheet(), 'Calculator sheet', 3960, true);
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const cx = getPrimaryBounds().w / 2;
  const cy = getPrimaryBounds().h / 2;
  const rawPts = res.ptsFt.map((p) => ({ x: p.x / ftPerPx, y: p.y / ftPerPx }));
  const pb = polygonBounds(rawPts);
  const pts = rawPts.map((p) => ({ x: p.x - pb.minX - pb.w / 2 + cx, y: p.y - pb.minY - pb.h / 2 + cy }));
  const name = ($('calcPlotNameInput').value || '').trim() || `Calc-${state.plots.length + 1}`;
  const plot = addPlot(pts, name);
  if (plot) focusOnPolygon(plot.pts);
}

// ---------- Edit PDF Inspector ----------
function openEditPdfDialog() {
  const body = $('editPdfBody');
  const vPlots = getAllVectorPlots();
  body.innerHTML = '';
  if (!vPlots.length) {
    body.innerHTML = '<p class="muted">No embedded vector plot polygons on this sheet. Use <strong>Draw</strong> to trace plots directly on the map.</p>';
  } else {
    for (const vp of vPlots) {
      const row = document.createElement('div');
      row.className = 'edit-pdf-row';
      const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
      const sqft = polygonAreaPx(vp.pts) * ftPerPx * ftPerPx;
      const cleanLayer = String(vp.layerName || '').replace(/\s*\([^)]*\)$/, '');
      const left = document.createElement('div');
      left.innerHTML = `<strong>Plot ${vp.name}</strong> <span class="muted">(${cleanLayer})</span><div class="muted">${formatArea(sqft, state.units.areaUnit, state.units, state.lang)}</div>`;
      const right = document.createElement('div');
      right.className = 'btn-row';
      const renameBtn = document.createElement('button');
      renameBtn.type = 'button'; renameBtn.className = 'btn-soft btn-xs'; renameBtn.textContent = t(state.lang, 'rename');
      renameBtn.addEventListener('click', () => {
        const next = prompt('New plot label:', vp.ref.name);
        if (next && next.trim()) { vp.ref.name = next.trim(); drawCanvas(); openEditPdfDialog(); renderLayersAndQuickJumps(); }
      });
      const addBtn = document.createElement('button');
      addBtn.type = 'button'; addBtn.className = 'btn-accent btn-xs'; addBtn.textContent = t(state.lang, 'addToPlots');
      addBtn.addEventListener('click', () => addPlot(vp.pts, vp.name, vp.color));
      right.append(renameBtn, addBtn);
      row.append(left, right);
      body.appendChild(row);
    }
  }
  $('editPdfDialog').showModal();
}

// ---------- Wire Events ----------
function bindEvents() {
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => requestAnimationFrame(resizeCanvas)).observe(mapStage);
  }
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.closeDialog).close());
  });

  const classificationToolsToggle = $('classificationToolsToggle');
  classificationToolsToggle.checked = state.classificationToolsEnabled;
  classificationToolsToggle.addEventListener('change', () => {
    state.classificationToolsEnabled = classificationToolsToggle.checked;
    try { localStorage.setItem('bhumitra.classification-tools', String(state.classificationToolsEnabled)); } catch { /* preference remains available for this session */ }
    state.plots.forEach((p) => {
      if (p.classificationColorOptIn === true) {
        p.colorMode = state.classificationToolsEnabled && (p.landClass || p.featureClass) ? 'classification' : 'manual';
      }
    });
    renderAll();
  });

  // Panel toggles
  $('toggleSetupBtn').addEventListener('click', () => {
    const hidden = $('workbench').classList.toggle('hide-setup');
    $('toggleSetupBtn').classList.toggle('active', !hidden);
    resizeCanvas();
  });
  $('togglePlotsBtn').addEventListener('click', () => {
    const hidden = $('workbench').classList.toggle('hide-plots');
    $('togglePlotsBtn').classList.toggle('active', !hidden);
    resizeCanvas();
  });
  $('closePlotsBtn').addEventListener('click', () => {
    $('workbench').classList.add('hide-plots');
    $('togglePlotsBtn').classList.remove('active');
    resizeCanvas();
  });

  // Result 3-tab switching (desktop)
  document.querySelectorAll('.result-tab[data-result-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setResultTab(btn.dataset.resultTab));
  });

  // Mobile bottom navigation (<= 900px)
  document.querySelectorAll('.mobile-nav-btn[data-mobile-view]').forEach((btn) => {
    btn.addEventListener('click', () => setMobileView(btn.dataset.mobileView));
  });

  // Mobile collapsible map options strip
  $('mobileOptionsToggleBtn')?.addEventListener('click', () => {
    const open = $('mapOptionsRow').classList.toggle('mobile-open');
    $('mobileOptionsToggleBtn').setAttribute('aria-expanded', String(open));
  });

  // Mobile collapsible Area Report & Batwara/Survey sections (replaces 3-tab bar)
  $('mobileAreaSecBtn')?.addEventListener('click', () => {
    const collapsed = $('tabPaneArea').classList.toggle('mobile-collapsed');
    $('mobileAreaSecBtn').setAttribute('aria-expanded', String(!collapsed));
    if (!collapsed) renderAreaReportTab();
  });
  $('mobileSurveySecBtn')?.addEventListener('click', () => {
    const collapsed = $('tabPaneSurvey').classList.toggle('mobile-collapsed');
    $('mobileSurveySecBtn').setAttribute('aria-expanded', String(!collapsed));
    if (!collapsed) renderSurveyTab();
  });

  // Language switcher
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    btn.addEventListener('click', () => { state.lang = btn.dataset.langBtn; applyTranslations(); });
  });

  // Menu popover
  $('menuBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('menuPopover');
    pop.hidden = !pop.hidden;
    $('menuBtn').setAttribute('aria-expanded', String(!pop.hidden));
  });
  document.addEventListener('click', () => {
    $('menuPopover').hidden = true;
    $('menuBtn').setAttribute('aria-expanded', 'false');
  });
  $('menuCalcBtn').addEventListener('click', () => {
    if (isMobileLayout()) setMobileView('setup');
    $('calcAccordion').open = true;
    requestAnimationFrame(() => $('calcAccordion').scrollIntoView({ behavior: 'smooth' }));
  });
  $('menuReportBtn').addEventListener('click', () => openPrintableReport(state, 'Land Measurement Report'));
  $('menuPlotOnlyBtn').addEventListener('click', () => openPrintableReport(state, 'Plot Only Sheet'));
  $('menuStartFreshBtn').addEventListener('click', startFresh);
  $('menuHelpBtn').addEventListener('click', () => $('helpDialog').showModal());
  $('helpBtn').addEventListener('click', () => $('helpDialog').showModal());
  ['menuManualBtn', 'menuPrivacyBtn', 'menuDisclaimerBtn'].forEach((id) => {
    $(id)?.addEventListener('click', () => $('infoLegalDialog').showModal());
  });
  ['helpOpenManualBtn', 'helpOpenPrivacyBtn', 'helpOpenDisclaimerBtn'].forEach((id) => {
    $(id)?.addEventListener('click', () => {
      $('helpDialog').close();
      $('infoLegalDialog').showModal();
    });
  });

  // Boundary lock & Vector PDF
  $('boundaryLockBtn').addEventListener('click', () => {
    state.boundaryLocked = !state.boundaryLocked;
    renderAll();
    showToast(state.boundaryLocked ? 'Boundary locked.' : 'Boundary unlocked.');
  });
  $('vectorPdfBtn').addEventListener('click', async () => {
    try { await exportVectorPdf(state); showToast('Vector PDF downloaded.'); }
    catch (e) { showToast('PDF export error: ' + e.message); }
  });

  // Map loaders
  $('loadA0Btn').addEventListener('click', loadA0Example);
  $('welcomeA0Btn').addEventListener('click', loadA0Example);
  $('welcomeOpenBtn').addEventListener('click', () => $('mapFileInput').click());
  $('changeMapBtn').addEventListener('click', () => $('mapFileInput').click());
  $('startFreshBtn').addEventListener('click', startFresh);
  $('blankPageBtn').addEventListener('click', () => activateMap(createBlankSheet(), 'Blank page', 3960, true));
  $('addSheetBtn').addEventListener('click', () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.pdf,.jpg,.jpeg,.png,.webp';
    inp.onchange = () => { if (inp.files[0]) handleMapFile(inp.files[0], true); };
    inp.click();
  });
  $('mapFileInput').addEventListener('change', (e) => { if (e.target.files[0]) handleMapFile(e.target.files[0]); e.target.value = ''; });

  const dz = $('openPdfDropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); if (e.dataTransfer.files[0]) handleMapFile(e.dataTransfer.files[0]); });

  $('welcomeCalcLink').addEventListener('click', () => {
    if (isMobileLayout()) setMobileView('setup');
    $('calcAccordion').open = true;
    requestAnimationFrame(() => $('calcAccordion').scrollIntoView({ behavior: 'smooth' }));
  });

  // Backup / restore / recent projects
  $('saveProjectNowBtn').addEventListener('click', () => { persistProject(); showToast('Project saved in browser.'); });
  if ($('saveCurrentSheetOfflineBtn')) {
    $('saveCurrentSheetOfflineBtn').addEventListener('click', () => { void openSaveSheetDialog(); });
  }
  if ($('ssConfirmSaveBtn')) {
    $('ssConfirmSaveBtn').addEventListener('click', () => { void confirmSaveCurrentSheetOffline(); });
  }
  if ($('ssOpenDupBtn')) {
    $('ssOpenDupBtn').addEventListener('click', () => {
      const dupId = state.pendingSaveDuplicateId;
      $('saveSheetDialog').close();
      if (dupId) void openSavedSheetById(dupId);
    });
  }
  window.addEventListener('online', updateNetworkStatusBadge);
  window.addEventListener('offline', updateNetworkStatusBadge);
  $('projectNotesInput').addEventListener('input', (e) => { state.projectNotes = e.target.value; persistProject(); });
  $('backupNowBtn').addEventListener('click', () => downloadJsonBackup(state));
  $('expBackupBtn').addEventListener('click', () => downloadJsonBackup(state));
  $('restoreBackupBtn').addEventListener('click', () => $('restoreFileInput').click());
  $('restoreFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try { restoreFromSnapshot(JSON.parse(await file.text())); }
    catch { showToast('Invalid backup JSON file.'); }
    e.target.value = '';
  });

  // Exports
  $('expExcelBtn').addEventListener('click', () => exportCsvExcel(state));
  $('expRegisterBtn').addEventListener('click', () => exportCsvExcel(state));
  $('expMapViewBtn').addEventListener('click', () => exportMapPng(canvas, state.projectName));
  $('expVectorPdfBtn').addEventListener('click', () => exportVectorPdf(state));
  $('expAreaCardBtn').addEventListener('click', () => { const p = state.plots.find((x) => x.id === state.selectedPlotId); if (p) exportPlotCardPng(p, state); });
  $('expCalcReportBtn').addEventListener('click', () => openPrintableReport(state, 'Calculation Report'));
  $('expLandReportBtn').addEventListener('click', () => openPrintableReport(state, 'Land Measurement Report'));
  $('expPlotOnlyBtn').addEventListener('click', () => openPrintableReport(state, 'Plot Only Sheet'));

  // Undo / redo / delete
  $('undoBtn').addEventListener('click', undo);
  $('redoBtn').addEventListener('click', redo);
  $('deletePlotBtn').addEventListener('click', () => {
    if (!state.selectedPlotId) return;
    pushUndo();
    state.plots = state.plots.filter((p) => p.id !== state.selectedPlotId);
    state.checkedPlotIds = state.checkedPlotIds.filter((x) => x !== state.selectedPlotId);
    state.selectedPlotId = null;
    persistProject();
    renderAll();
    showToast(t(state.lang, 'plotDeleted'));
  });

  // Batch Worked Plots controls
  $('clearAllPlotsBtn').addEventListener('click', () => {
    if (!state.plots.length) return;
    pushUndo();
    state.plots = [];
    state.checkedPlotIds = [];
    state.selectedPlotId = null;
    state.overlapPoly = null;
    state.divisionPreview = null;
    $('overlapStatusBanner').hidden = true;
    persistProject();
    renderAll();
    showToast('Cleared all worked plots.');
  });

  $('mergeSelectedBtn').addEventListener('click', () => {
    const selected = state.plots.filter((p) => state.checkedPlotIds.includes(p.id));
    if (selected.length < 2) return;
    const hull = mergePolygonsHull(selected.map((p) => p.pts));
    const names = selected.map((p) => p.name).join('+');
    const shared = (key) => selected.every((p) => (p[key] || '') === (selected[0][key] || '')) ? (selected[0][key] || '') : '';
    addPlot(hull, `Merged-${names}`, shared('color') || '#454694', selected[0].layer || '', {
      landClass: shared('landClass'),
      landClassSource: shared('landClassSource'),
      featureClass: shared('featureClass'),
      featureClassSource: shared('featureClassSource'),
      classificationColorOptIn: selected.every((p) => p.classificationColorOptIn === true) && Boolean(shared('landClass') || shared('featureClass')),
      colorMode: state.classificationToolsEnabled && selected.every((p) => p.classificationColorOptIn === true) && Boolean(shared('landClass') || shared('featureClass'))
        ? (selected[0].colorMode || 'manual')
        : 'manual',
    });
  });

  $('checkOverlapBtn').addEventListener('click', () => {
    const selected = state.plots.filter((p) => state.checkedPlotIds.includes(p.id));
    if (selected.length < 2) return;
    const inter = intersectPolygonComponents(selected[0].pts, selected[1].pts);
    const banner = $('overlapStatusBanner');
    if (inter.length) {
      const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
      const sqft = inter.reduce((sum, piece) => sum + polygonAreaPx(piece), 0) * ftPerPx * ftPerPx;
      state.overlapPoly = inter;
      state.overlapLabel = `Overlap: ${formatArea(sqft, state.units.areaUnit, state.units, state.lang)}`;
      banner.hidden = false;
      banner.textContent = `Overlap of ${selected[0].name} and ${selected[1].name}: ${formatArea(sqft, 'decimal', state.units, state.lang)} · ${formatArea(sqft, 'sqft', state.units, state.lang)}`;
    } else {
      state.overlapPoly = null;
      state.overlapLabel = '';
      banner.hidden = false;
      banner.textContent = `No overlap between ${selected[0].name} and ${selected[1].name}.`;
    }
    updateBatchBar();
    drawCanvas();
  });

  $('hideOverlapBtn').addEventListener('click', () => {
    state.overlapPoly = null;
    state.overlapLabel = '';
    $('overlapStatusBanner').hidden = true;
    updateBatchBar();
    drawCanvas();
  });

  $('openBlankSelectedBtn').addEventListener('click', () => {
    const selected = state.plots.filter((p) => state.checkedPlotIds.includes(p.id));
    if (!selected.length) return;
    openPrintableReport({ ...state, plots: selected }, `Selected Plots (${selected.length})`);
  });

  // Area report tab editing
  $('areaPlotNameInput').addEventListener('input', (e) => {
    const p = state.plots.find((x) => x.id === state.selectedPlotId);
    if (!p) return;
    p.name = e.target.value;
    persistProject();
    renderPlotsList();
    drawCanvas();
  });
  $('areaPlotLayerInput').addEventListener('input', (e) => {
    const p = state.plots.find((x) => x.id === state.selectedPlotId);
    if (!p) return;
    p.layer = e.target.value;
    persistProject();
    renderPlotsList();
  });
  $('areaExpCardBtn').addEventListener('click', () => { const p = state.plots.find((x) => x.id === state.selectedPlotId); if (p) exportPlotCardPng(p, state); });
  $('areaExpReportBtn').addEventListener('click', () => openPrintableReport(state, 'Calculation Report'));
  $('areaGoSurveyBtn').addEventListener('click', () => setResultTab('survey'));

  // Survey tab controls
  $('surveyDivideMethod').addEventListener('change', (e) => {
    $('surveyPartsWrap').hidden = e.target.value !== 'equal';
    $('surveyRatioWrap').hidden = e.target.value !== 'ratio';
    $('surveySharesWrap').hidden = e.target.value !== 'shares';
  });
  $('previewDivisionBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) return;
    const method = $('surveyDivideMethod').value;
    const axis = $('surveyCutAxisSelect').value || 'auto';
    state.divisionLabels = null;
    if (method === 'equal') {
      const n = Number($('surveyPartsInput').value) || 2;
      state.divisionPreview = splitPolygonIntoN(sel.pts, n, axis);
    } else if (method === 'shares') {
      const tokens = normalizeDigits($('surveySharesInput').value || '')
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const labels = [];
      const weights = [];
      tokens.forEach((tok, idx) => {
        const parts = tok.split(':');
        if (parts.length >= 2) {
          const w = parseFloat(parts[1]);
          if (w > 0) { labels.push(parts[0].trim() || `S${idx + 1}`); weights.push(w); }
        } else {
          const w = parseFloat(tok);
          if (w > 0) { labels.push(`Share${idx + 1}`); weights.push(w); }
        }
      });
      if (weights.length < 2) {
        showToast('Enter at least 2 valid shares, e.g. Ram: 1, Shyam: 2');
        return;
      }
      state.divisionLabels = labels;
      state.divisionPreview = splitPolygonByWeights(sel.pts, weights, axis);
    } else {
      const ratio = (Number($('surveyRatioInput').value) || 50) / 100;
      state.divisionPreview = splitPolygonByRatio(sel.pts, ratio, axis);
    }
    renderSurveyTab();
    drawCanvas();
  });
  $('clearPreviewBtn').addEventListener('click', () => {
    state.divisionPreview = null;
    state.divisionLabels = null;
    renderSurveyTab();
    drawCanvas();
  });
  $('commitDivisionBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (sel && state.divisionPreview) runBatwaraSplit(sel, state.divisionPreview, state.divisionLabels);
  });
  $('plotNotesInput').addEventListener('input', (e) => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) return;
    sel.notes = e.target.value;
    persistProject();
  });

  // Zoom & rotation
  $('zoomOutBtn').addEventListener('click', () => setZoom(state.view.zoom / 1.2));
  $('zoomInBtn').addEventListener('click', () => setZoom(state.view.zoom * 1.2));
  $('zoomSlider').addEventListener('input', (e) => setZoom(Number(e.target.value) / 100));
  $('zoomInput').addEventListener('change', (e) => setZoom(Number(e.target.value) / 100));
  $('fitMapBtn').addEventListener('click', fitWholeMap);
  $('rotLeftBtn').addEventListener('click', () => { state.view.rotation -= 15; syncZoomControls(); drawCanvas(); });
  $('rotRightBtn').addEventListener('click', () => { state.view.rotation += 15; syncZoomControls(); drawCanvas(); });
  $('rotSlider').addEventListener('input', (e) => { state.view.rotation = Number(e.target.value); drawCanvas(); });

  // Layer filters & find plot
  $('topLayerFilter').addEventListener('change', (e) => { state.layerFilter = e.target.value; renderLayersAndQuickJumps(); drawCanvas(); });
  $('searchLayerSelect').addEventListener('change', (e) => { state.layerFilter = e.target.value; renderLayersAndQuickJumps(); drawCanvas(); });
  $('topFindBtn').addEventListener('click', () => findPlotByQuery($('topFindInput').value));
  $('topFindInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') findPlotByQuery($('topFindInput').value); });
  $('sidebarFindBtn').addEventListener('click', () => findPlotByQuery($('sidebarFindInput').value));
  $('sidebarFindInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') findPlotByQuery($('sidebarFindInput').value); });
  if ($('verifyOrigLabelBtn')) {
    $('verifyOrigLabelBtn').addEventListener('click', verifyPlotLabelOnSheet);
  }

  // Tool strip buttons
  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tool = btn.dataset.tool;
      setTool(tool);
      if (tool === 'batwara' && state.selectedPlotId) $('batwaraDialog').showModal();
    });
  });
  // editPdfToolBtn is wired in studioModals.js (inline Edit PDF CAD studio bar)

  // Batwara ratio dialog
  $('batwaraRatioRange').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    $('batwaraRatioVal').textContent = `${v}% / ${100 - v}%`;
  });
  $('applyBatwaraRatioBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) return;
    const parts = splitPolygonByRatio(sel.pts, Number($('batwaraRatioRange').value) / 100);
    if (parts) { runBatwaraSplit(sel, parts); $('batwaraDialog').close(); }
  });

  // Scale pills & Other / Known area
  document.querySelectorAll('.scale-pill[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pushUndo();
      state.scaleDenom = Number(btn.dataset.scale);
      state.scaleConfirmed = true;
      persistProject();
      renderAll();
      showToast(t(state.lang, 'calibrateApplied', { scale: state.scaleDenom }));
    });
  });
  $('otherScalesToggleBtn').addEventListener('click', () => {
    const w = $('otherScalesWrap');
    w.hidden = !w.hidden;
  });
  $('knownAreaScaleBtn').addEventListener('click', () => {
    $('knownAreaInline').hidden = !$('knownAreaInline').hidden;
  });
  $('applyKnownAreaBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) { showToast(t(state.lang, 'noPlotSelected')); return; }
    const val = parseFloat($('knownAreaInput').value);
    const unit = $('knownAreaUnitSelect').value;
    if (!(val > 0)) return;
    const targetSqFt = areaToSqFt(val, unit, state.units);
    const areaPx = polygonAreaPx(sel.pts);
    if (areaPx <= 0) return;
    const ftPerPx = Math.sqrt(targetSqFt / areaPx);
    const newDenom = Math.max(1, Math.round(ftPerPx * 30.48 * PX_PER_CM));
    pushUndo();
    state.scaleDenom = newDenom;
    state.scaleConfirmed = true;
    persistProject();
    renderAll();
    showToast(`Scale derived from known area: 1:${newDenom}`);
  });

  // Scale banner & dialog
  $('bannerGotItBtn').addEventListener('click', () => { state.scaleBannerDismissed = true; $('scaleWarningBanner').hidden = true; });
  const openScaleDlg = () => {
    $('directScaleInput').value = state.scaleDenom;
    $('calPxInput').value = '';
    $('calRealInput').value = '';
    $('scaleDialog').showModal();
  };
  $('bannerCalibrateBtn').addEventListener('click', openScaleDlg);
  $('calibrateScaleBtn').addEventListener('click', openScaleDlg);
  $('customScaleBtn').addEventListener('click', openScaleDlg);
  $('applyScaleBtn').addEventListener('click', () => {
    const px = parseFloat($('calPxInput').value);
    const realFt = parseFloat($('calRealInput').value);
    pushUndo();
    if (px > 0 && realFt > 0) {
      state.scaleDenom = Math.max(1, Math.round((realFt * 30.48) / (px / PX_PER_CM)));
    } else {
      state.scaleDenom = Math.max(1, Math.round(parseFloat($('directScaleInput').value) || 3960));
    }
    state.scaleConfirmed = true;
    $('scaleDialog').close();
    persistProject();
    renderAll();
    showToast(t(state.lang, 'calibrateApplied', { scale: state.scaleDenom }));
  });

  // Sheet styling
  const swRow = $('lineColorSwatches');
  LINE_COLOR_SWATCHES.forEach((sw) => {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'color-swatch'; btn.title = sw.label; btn.style.background = sw.color;
    btn.addEventListener('click', () => {
      if (state.sheets[0]) {
        state.sheets[0].lineColor = sw.color;
        swRow.querySelectorAll('.color-swatch').forEach((x) => x.classList.remove('active'));
        btn.classList.add('active');
        drawCanvas();
      }
    });
    swRow.appendChild(btn);
  });
  $('lineWidthRange').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    $('lineWidthLabel').textContent = `${v.toFixed(1)}px`;
    if (state.sheets[0]) state.sheets[0].lineWidth = v;
    drawCanvas();
  });
  $('fadeTextSelect').addEventListener('change', (e) => { if (state.sheets[0]) state.sheets[0].fadeText = e.target.value; drawCanvas(); });
  $('mapOnlyCheck').addEventListener('change', (e) => { if (state.sheets[0]) state.sheets[0].mapOnly = e.target.checked; drawCanvas(); });

  // Units
  $('lengthUnitSelect').addEventListener('change', (e) => { state.units.lengthUnit = e.target.value; renderAll(); });
  $('areaUnitSelect').addEventListener('change', (e) => { state.units.areaUnit = e.target.value; $('workedAreaUnitSelect').value = e.target.value; renderAll(); });
  $('workedAreaUnitSelect').addEventListener('change', (e) => { state.units.areaUnit = e.target.value; $('areaUnitSelect').value = e.target.value; renderAll(); });
  $('kathaPresetSelect').addEventListener('change', (e) => {
    const preset = KATHA_PRESETS.find((p) => p.id === e.target.value);
    if (!preset) return;
    state.units.presetId = preset.id;
    if (preset.id !== 'custom') {
      state.units.sqftPerKatha = preset.sqftPerKatha;
      state.units.dhurPerKatha = preset.dhurPerKatha;
      state.units.kathaPerBigha = preset.kathaPerBigha;
      state.units.laggiHath = preset.laggiHath;
      $('sqftPerKathaInput').value = preset.sqftPerKatha;
      $('dhurPerKathaInput').value = preset.dhurPerKatha;
      $('kathaPerBighaInput').value = preset.kathaPerBigha;
      $('laggiHathInput').value = preset.laggiHath;
    }
    renderAll();
  });
  ['sqftPerKathaInput', 'dhurPerKathaInput', 'kathaPerBighaInput', 'ftPerLatthaInput', 'laggiHathInput'].forEach((id) => {
    $(id).addEventListener('input', () => {
      state.units.presetId = 'custom';
      $('kathaPresetSelect').value = 'custom';
      state.units.sqftPerKatha = parseFloat($('sqftPerKathaInput').value) || 1901.25;
      state.units.dhurPerKatha = parseFloat($('dhurPerKathaInput').value) || 20;
      state.units.kathaPerBigha = parseFloat($('kathaPerBighaInput').value) || 20;
      state.units.ftPerLattha = parseFloat($('ftPerLatthaInput').value) || 5.5;
      state.units.laggiHath = parseFloat($('laggiHathInput').value) || 6.5;
      renderAll();
    });
  });

  // Calculator
  document.querySelectorAll('[data-calc-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const mode = tab.dataset.calcTab;
      document.querySelectorAll('[data-calc-tab]').forEach((x) => x.classList.toggle('active', x === tab));
      $('calcShapesPane').hidden = mode !== 'shapes';
      $('calcConverterPane').hidden = mode !== 'converter';
    });
  });
  $('calcShapeSelect').addEventListener('change', renderCalcInputs);
  $('calcLengthUnitSelect').addEventListener('change', updateCalculatorResult);
  $('calcDrawPlotBtn').addEventListener('click', insertCalculatorPlot);
  $('calcAddToMapBtn').addEventListener('click', insertCalculatorPlot);
  $('convValueInput').addEventListener('input', updateConverterTable);
  $('convUnitSelect').addEventListener('change', updateConverterTable);

  // Mauja target & boundary
  $('setMaujaAreaBtn').addEventListener('click', () => $('maujaDialog').showModal());
  $('applyMaujaBtn').addEventListener('click', () => {
    const val = parseFloat($('maujaTargetInput').value);
    const unit = $('maujaTargetUnitSelect').value;
    if (val > 0) { state.maujaTargetSqFt = areaToSqFt(val, unit, state.units); persistProject(); renderPlotsList(); }
    $('maujaDialog').close();
  });
  $('measureMaujaBtn').addEventListener('click', () => {
    state.drawPts = [];
    state.maujaBoundaryMode = false;
    setTool('draw');
    state.maujaBoundaryMode = true;
    setStatus('Click corners of the Mauja boundary. Double-click or press Enter to lock.');
  });

  // Status strip options
  $('showLabelsCheck').addEventListener('change', (e) => { state.options.labels = e.target.checked; drawCanvas(); });
  $('showSideLengthsCheck').addEventListener('change', (e) => { state.options.sideLengths = e.target.checked; drawCanvas(); });
  $('cornerNamesSelect').addEventListener('change', (e) => { state.options.cornerNames = e.target.value; drawCanvas(); });
  $('zoomSpeedRange').addEventListener('input', (e) => { state.options.zoomSpeed = Number(e.target.value); $('zoomSpeedLabel').textContent = `${state.options.zoomSpeed.toFixed(1)}×`; });
  $('snapModeSelect').addEventListener('change', (e) => { state.options.snap = e.target.value; state.lastSnap = null; persistProject(); drawCanvas(); });
  if ($('epbCadSnapSelect')) {
    $('epbCadSnapSelect').addEventListener('change', (e) => {
      state.options.cadSnap = e.target.value;
      state.lastSnap = null;
      persistProject();
      drawCanvas();
    });
  }
  if ($('epbOrthoCheck')) {
    $('epbOrthoCheck').addEventListener('change', (e) => {
      state.options.ortho = e.target.checked;
      state.lastSnap = null;
      persistProject();
      drawCanvas();
    });
  }
  $('pointerColorInput').addEventListener('input', (e) => { state.options.pointerColor = e.target.value; drawCanvas(); });
  $('magnifierCheck').addEventListener('change', (e) => { state.options.magnifier = e.target.checked; if (!e.target.checked) loupeCanvas.hidden = true; });
  $('lockCornersCheck').addEventListener('change', (e) => { state.options.lockCorners = e.target.checked; drawCanvas(); });
  if ($('sharedBoundaryCheck')) {
    $('sharedBoundaryCheck').addEventListener('change', (e) => {
      state.options.sharedBoundary = e.target.checked;
      persistProject();
    });
  }
  $('overviewCheck').addEventListener('change', (e) => { state.options.overview = e.target.checked; overviewCanvas.hidden = !e.target.checked; if (e.target.checked) drawOverview(); });

  $('searchWorkedInput').addEventListener('input', renderPlotsList);

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.code === 'Space') { state.isSpaceDown = true; canvas.style.cursor = 'grab'; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    const k = e.key.toLowerCase();
    if (k === 'v') setTool('pan');
    else if (k === 'd' && state.mapLoaded) setTool('draw');
    else if (k === 'a' && state.mapLoaded) setTool('autodetect');
    else if (k === 'r' && state.mapLoaded) setTool('measure');
    else if (k === 'c' && state.selectedPlotId) setTool('batwara');
    else if (k === 'f' || k === '0') fitWholeMap();
    else if (k === 'l') { state.options.labels = !state.options.labels; $('showLabelsCheck').checked = state.options.labels; drawCanvas(); }
    else if (e.key === '+' || e.key === '=') setZoom(state.view.zoom * 1.2);
    else if (e.key === '-') setZoom(state.view.zoom / 1.2);
    else if (e.key === 'Escape') setTool('pan', { cancelDraft: true });
    else if (e.key === 'Enter' && (state.tool === 'draw' || state.maujaBoundaryMode)) finishDraw();
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.tool === 'draw' && state.drawPts.length) { state.drawPts.pop(); drawCanvas(); }
      else if (state.selectedPlotId) {
        const sel = state.plots.find((p) => p.id === state.selectedPlotId);
        if (sel && state.selectedVertexIdx != null && sel.pts.length > 3) {
          pushUndo(); sel.pts.splice(state.selectedVertexIdx, 1); state.selectedVertexIdx = null; persistProject(); renderAll();
        }
      }
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const sel = state.plots.find((p) => p.id === state.selectedPlotId);
      if (sel && state.selectedVertexIdx != null && !sel.locked && !state.options.lockCorners) {
        e.preventDefault();
        const shared = state.options.sharedBoundary
          ? findSharedVertexMatches(state.plots, sel.id, state.selectedVertexIdx, 2.5)
          : [];
        const step = e.shiftKey ? 10 : 1;
        const pt = sel.pts[state.selectedVertexIdx];
        if (e.key === 'ArrowUp') pt.y -= step;
        if (e.key === 'ArrowDown') pt.y += step;
        if (e.key === 'ArrowLeft') pt.x -= step;
        if (e.key === 'ArrowRight') pt.x += step;
        for (const m of shared) {
          const np = state.plots.find((p) => p.id === m.plotId);
          if (np && !np.locked && np.pts[m.vertexIdx]) {
            np.pts[m.vertexIdx] = { x: pt.x, y: pt.y };
          }
        }
        persistProject();
        renderPlotsList();
        if (state.resultTab === 'area') renderAreaReportTab();
        if (state.resultTab === 'survey') renderSurveyTab();
        drawCanvas();
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') { state.isSpaceDown = false; canvas.style.cursor = state.tool === 'pan' ? 'grab' : 'crosshair'; }
  });
  // Flush active session before closing/backgrounding tab so new tabs always reopen the latest PDF & edits
  window.addEventListener('pagehide', () => flushPersist());
  window.addEventListener('beforeunload', () => flushPersist());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPersist();
  });
}

// Initialize
updateUnitSelectors();
bindEvents();
setMobileView('map');
$('tabPaneSurvey')?.classList.add('mobile-collapsed');
const studio = initStudioModals({
  $,
  state,
  showToast,
  setStatus,
  pushUndo,
  persistProject,
  renderAll,
  drawCanvas,
  addPlot,
  focusOnPolygon,
  fitWholeMap,
  setTool,
  setResultTab,
  setMobileView,
});
void studio;
resizeCanvas();
applyTranslations();
updateNetworkStatusBadge();
syncSaveCurrentSheetButton();
void refreshSavedSheets();
void hydrateActiveSession();
