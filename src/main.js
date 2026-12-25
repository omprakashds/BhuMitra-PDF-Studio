// BhuMitra PDF Studio — Main application controller & interactive canvas engine

import { t } from './i18n.js';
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
  cornerName,
  findNearestVertex,
  PX_PER_CM,
  feetPerPixelFromScale,
  feetPerCmFromScale,
} from './geometry.js';
import { WELCOME_PLOTS, createA0ExampleSheet, LINE_COLOR_SWATCHES } from './sampleData.js';
import {
  loadRecentProjects,
  saveRecentProject,
  clearAutosave,
  downloadJsonBackup,
} from './storage.js';
import { loadFileAsSheet, createBlankSheet } from './pdfLoader.js';
import {
  exportVectorPdf,
  exportMapPng,
  exportPlotCardPng,
  exportCsvExcel,
  openPrintableReport,
} from './exports.js';

const PLOT_COLORS = ['#007a63', '#d95b37', '#2563eb', '#7c3aed', '#d97706', '#0d9488', '#be185d'];

const state = {
  lang: 'en',
  projectId: `proj-${Date.now()}`,
  projectName: '',
  mapLoaded: false,
  sheets: [],
  plots: [], // { id, name, pts: [{x,y}], color, locked }
  selectedPlotId: null,
  selectedVertexIdx: null,
  highlightedPlotName: null,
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
    pointerColor: '#d95b37',
    magnifier: false,
    lockCorners: false,
    overview: false,
  },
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
  gcpPoints: [],
  recentProjects: loadRecentProjects(),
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
      maujaBoundary: state.maujaBoundary,
      scaleDenom: state.scaleDenom,
      scaleConfirmed: state.scaleConfirmed,
    }),
  );
  const snap = JSON.parse(state.undoStack.pop());
  Object.assign(state, snap);
  persistProject();
  renderAll();
}

function redo() {
  if (!state.redoStack.length) return;
  state.undoStack.push(
    JSON.stringify({
      plots: state.plots,
      selectedPlotId: state.selectedPlotId,
      maujaBoundary: state.maujaBoundary,
      scaleDenom: state.scaleDenom,
      scaleConfirmed: state.scaleConfirmed,
    }),
  );
  const snap = JSON.parse(state.redoStack.pop());
  Object.assign(state, snap);
  persistProject();
  renderAll();
}

function persistProject() {
  if (!state.mapLoaded) return;
  saveRecentProject(state);
  state.recentProjects = loadRecentProjects();
  $('savedBadge').hidden = false;
  renderRecentProjects();
}

// ---------- Coordinate transforms ----------
function getCanvasSize() {
  const rect = mapStage.getBoundingClientRect();
  return { w: Math.max(100, rect.width), h: Math.max(100, rect.height) };
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const { w, h } = getCanvasSize();
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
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
  return {
    x: dx * cos - dy * sin + (getPrimaryBounds().w / 2 + getPrimaryBounds().minX),
    y: dx * sin + dy * cos + (getPrimaryBounds().h / 2 + getPrimaryBounds().minY),
  };
}

function worldToScreen(wx, wy) {
  const { w, h } = getCanvasSize();
  const b = getPrimaryBounds();
  const ox = wx - (b.minX + b.w / 2);
  const oy = wy - (b.minY + b.h / 2);
  const rad = (state.view.rotation * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  return {
    x: w / 2 + state.view.x + (ox * cos - oy * sin) * state.view.zoom,
    y: h / 2 + state.view.y + (ox * sin + oy * cos) * state.view.zoom,
  };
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
  const pad = 48;
  const z = Math.min((w - pad) / b.w, (h - pad) / b.h);
  state.view.zoom = Math.max(0.25, Math.min(2.5, z));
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
  const targetZ = Math.min(3.5, Math.max(0.5, Math.min((w * 0.55) / Math.max(40, pb.w), (h * 0.55) / Math.max(40, pb.h))));
  state.view.zoom = targetZ;
  state.view.rotation = 0;
  const cx = pb.minX + pb.w / 2;
  const cy = pb.minY + pb.h / 2;
  state.view.x = -(cx - (b.minX + b.w / 2)) * targetZ;
  state.view.y = -(cy - (b.minY + b.h / 2)) * targetZ;
  syncZoomControls();
  drawCanvas();
}

function getAllVectorPlots() {
  const out = [];
  for (const sheet of state.sheets) {
    if (!sheet.visible) continue;
    for (const layer of sheet.layers || []) {
      if (!layer.visible) continue;
      if (state.layerFilter !== 'all' && state.layerFilter !== layer.id) continue;
      const ox = (sheet.offsetX || 0) + (layer.offsetX || 0);
      const oy = (sheet.offsetY || 0) + (layer.offsetY || 0);
      for (const lp of layer.plots || []) {
        out.push({
          layerId: layer.id,
          layerName: layer.name,
          color: layer.color,
          name: lp.name,
          pts: lp.pts.map((p) => ({ x: p.x + ox, y: p.y + oy })),
          ref: lp,
        });
      }
    }
  }
  return out;
}

function maybeSnap(pt) {
  if (state.options.snap === 'off') return pt;
  const polys = state.plots.map((p) => p.pts).concat(getAllVectorPlots().map((v) => v.pts));
  const hit = findNearestVertex(pt, polys, 18 / Math.max(0.4, state.view.zoom));
  return hit || pt;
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

  // Draw Mauja boundary if set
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
    const isSel = p.id === state.selectedPlotId;
    drawPolygonPlot(p, isSel, ftPerPx);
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

  // Draw GPS pins
  for (const g of state.gcpPoints) {
    if (g.x != null && g.y != null) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(g.x, g.y, 6 / state.view.zoom, 0, Math.PI * 2);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 / state.view.zoom;
      ctx.stroke();
      drawTag(g.x, g.y - 16 / state.view.zoom, g.label, '#2563eb', '#fff');
      ctx.restore();
    }
  }

  ctx.restore();

  updateScaleHud();
  if (state.options.overview) drawOverview();
}

function drawWelcomeSample() {
  // Warm paper background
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

    // White sheet backing with subtle drop shadow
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
      // Subtle engineering grid for blank canvas
      ctx.save();
      ctx.strokeStyle = '#eef1f6';
      ctx.lineWidth = 1;
      for (let x = sx; x <= sx + sheet.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, sy);
        ctx.lineTo(x, sy + sheet.height);
        ctx.stroke();
      }
      for (let y = sy; y <= sy + sheet.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(sx, y);
        ctx.lineTo(sx + sheet.width, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Vector layers (e.g. A0 example Red & Blue layers)
    for (const layer of sheet.layers || []) {
      if (!layer.visible) continue;
      if (state.layerFilter !== 'all' && state.layerFilter !== layer.id) continue;
      const ox = sx + (layer.offsetX || 0);
      const oy = sy + (layer.offsetY || 0);
      const stroke = sheet.lineColor && sheet.lineColor !== '#000000' ? sheet.lineColor : layer.color;

      for (const lp of layer.plots || []) {
        const isMatched =
          state.highlightedPlotName &&
          String(lp.name).toLowerCase() === String(state.highlightedPlotName).toLowerCase();

        ctx.save();
        ctx.beginPath();
        lp.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + ox, p.y + oy) : ctx.lineTo(p.x + ox, p.y + oy)));
        ctx.closePath();
        if (isMatched) {
          ctx.fillStyle = 'rgba(217, 91, 55, 0.22)';
          ctx.fill();
        }
        ctx.strokeStyle = isMatched ? '#d95b37' : stroke;
        ctx.lineWidth = (isMatched ? 3 : sheet.lineWidth || 1.8) / Math.max(0.5, state.view.zoom * 0.85);
        ctx.stroke();

        if (!sheet.mapOnly && state.options.labels) {
          const c = polygonCentroid(lp.pts);
          const alpha = sheet.fadeText === 'all' ? 0.25 : sheet.fadeText === 'names' ? 0.5 : 1;
          ctx.globalAlpha = alpha;
          ctx.font = `700 ${Math.max(11, 15 / Math.max(0.7, state.view.zoom * 0.8))}px Inter, Arial, sans-serif`;
          ctx.fillStyle = isMatched ? '#b83f1d' : stroke;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(lp.name), c.x + ox, c.y + oy);
        }
        ctx.restore();
      }
    }
  }
}

function drawPolygonPlot(plot, isSel, ftPerPx) {
  const pts = plot.pts;
  if (!pts || pts.length < 3) return;
  const color = plot.color || '#007a63';

  ctx.save();
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = isSel ? 'rgba(0, 122, 99, 0.2)' : 'rgba(0, 122, 99, 0.1)';
  ctx.fill();
  ctx.strokeStyle = isSel ? '#d95b37' : color;
  ctx.lineWidth = (isSel ? 2.8 : 2) / state.view.zoom;
  ctx.stroke();

  // Labels & area inside plot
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

  // Side lengths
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

  // Corner handles & names
  const showCorners =
    state.options.cornerNames === 'always' ||
    (state.options.cornerNames === 'dim' && isSel) ||
    (state.options.cornerNames === 'fade' && isSel && Date.now() - state.lastActionAt < 4000);

  pts.forEach((pt, idx) => {
    const isVertSel = isSel && state.selectedVertexIdx === idx;
    if (isSel || showCorners) {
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
    p.pts.forEach((pt, i) => {
      const px = ox + pt.x * s;
      const py = oy + pt.y * s;
      if (i === 0) overviewCtx.moveTo(px, py);
      else overviewCtx.lineTo(px, py);
    });
    overviewCtx.closePath();
    overviewCtx.fillStyle = 'rgba(0, 122, 99, 0.35)';
    overviewCtx.fill();
  }

  // Viewport rectangle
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
  loupeCtx.drawImage(
    canvas,
    (sx - srcSize / 2) * dpr,
    (sy - srcSize / 2) * dpr,
    srcSize * dpr,
    srcSize * dpr,
    0,
    0,
    size,
    size,
  );
  // Crosshair
  loupeCtx.strokeStyle = state.options.pointerColor;
  loupeCtx.lineWidth = 1;
  loupeCtx.beginPath();
  loupeCtx.moveTo(size / 2, 0);
  loupeCtx.lineTo(size / 2, size);
  loupeCtx.moveTo(0, size / 2);
  loupeCtx.lineTo(size, size / 2);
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

  // Nice round scale bar (~72px ≈ 1.9 cm)
  const rawFt = feetPerPixelFromScale(state.scaleDenom) * 72 / state.view.zoom;
  const nice = [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000].find((v) => v >= rawFt * 0.7) || 2500;
  const barPx = Math.max(40, Math.min(130, (nice / (feetPerPixelFromScale(state.scaleDenom) / state.view.zoom))));
  $('scaleBarLabel').textContent = `${nice} ft`;
  $('scaleBarLine').style.width = `${Math.round(barPx)}px`;
}

// ---------- Map Loading ----------
function activateMap(sheet, projectName) {
  state.sheets = [sheet];
  state.projectName = projectName || sheet.name;
  state.projectId = `proj-${Date.now()}`;
  state.mapLoaded = true;
  state.plots = [];
  state.selectedPlotId = null;
  state.highlightedPlotName = null;
  state.maujaBoundary = null;
  state.boundaryLocked = false;
  state.scaleDenom = 3960;
  state.scaleConfirmed = false;
  state.scaleBannerDismissed = false;
  state.layerFilter = 'all';
  state.undoStack = [];
  state.redoStack = [];
  state.drawPts = [];
  state.measurePts = [];
  state.batwaraPts = [];

  setTool('pan');
  fitWholeMap();
  persistProject();
  renderAll();

  if (sheet.kind === 'vector-example') {
    setStatus(t(state.lang, 'twoLayerHint'));
  } else {
    setStatus(`${sheet.name} (${sheet.width}×${sheet.height}px)`);
  }
}

function loadA0Example() {
  activateMap(createA0ExampleSheet(), 'A0 example.pdf');
}

async function handleMapFile(file, asAdditionalSheet = false) {
  try {
    showToast(`Loading ${file.name}…`);
    const sheet = await loadFileAsSheet(file);
    if (asAdditionalSheet && state.mapLoaded) {
      sheet.offsetX = state.sheets.length * 40;
      state.sheets.push(sheet);
      persistProject();
      renderAll();
      showToast(`Added sheet: ${file.name}`);
    } else {
      activateMap(sheet, file.name);
      showToast(`Loaded: ${file.name}`);
    }
  } catch (err) {
    showToast(err.message || 'Could not load file.');
  }
}

function startFresh() {
  state.mapLoaded = false;
  state.sheets = [];
  state.plots = [];
  state.selectedPlotId = null;
  state.highlightedPlotName = null;
  state.maujaBoundary = null;
  state.boundaryLocked = false;
  state.gcpPoints = [];
  state.drawPts = [];
  state.measurePts = [];
  state.batwaraPts = [];
  clearAutosave();
  state.view = { x: 0, y: 0, zoom: 1, rotation: 0 };
  setStatus(t(state.lang, 'openPdfToBegin'));
  $('savedBadge').hidden = true;
  renderAll();
}

// ---------- Tools & Interactions ----------
function setTool(tool) {
  state.tool = tool;
  state.drawPts = [];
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

function addPlot(pts, name, color) {
  if (!pts || pts.length < 3) return null;
  pushUndo();
  const id = `plot-${Date.now()}-${Math.floor(Math.random() * 999)}`;
  const plot = {
    id,
    name: name || String(state.plots.length + 1),
    pts: pts.map((p) => ({ x: p.x, y: p.y })),
    color: color || PLOT_COLORS[state.plots.length % PLOT_COLORS.length],
    locked: false,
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

function findPlotByQuery(query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return;
  const parts = q.split(',').map((s) => s.trim()).filter(Boolean);
  const target = parts[0];

  // Search worked plots first
  const wp = state.plots.find((p) => p.name.toLowerCase() === target);
  if (wp) {
    state.selectedPlotId = wp.id;
    state.highlightedPlotName = wp.name;
    focusOnPolygon(wp.pts);
    renderPlotsList();
    return;
  }

  // Search vector layer plots
  const vp = getAllVectorPlots().find((v) => v.name.toLowerCase() === target);
  if (vp) {
    state.highlightedPlotName = vp.name;
    focusOnPolygon(vp.pts);
    showToast(`Found plot ${vp.name} on ${vp.layerName}.`);
    return;
  }

  // Search PDF extracted text labels
  for (const s of state.sheets) {
    const lbl = (s.detectedLabels || []).find((l) => l.label.toLowerCase() === target);
    if (lbl) {
      focusOnPolygon([
        { x: lbl.x - 40, y: lbl.y - 40 },
        { x: lbl.x + 40, y: lbl.y + 40 },
      ]);
      showToast(`Jumped to label ${lbl.label}.`);
      return;
    }
  }

  showToast(t(state.lang, 'plotNotFound', { q: target }));
}

function runBatwaraSplit(plot, splitParts) {
  if (!plot || !splitParts) return;
  pushUndo();
  const idx = state.plots.findIndex((p) => p.id === plot.id);
  if (idx === -1) return;
  const pA = {
    id: `plot-${Date.now()}-a`,
    name: `${plot.name}-A`,
    pts: splitParts[0],
    color: PLOT_COLORS[idx % PLOT_COLORS.length],
    locked: false,
  };
  const pB = {
    id: `plot-${Date.now()}-b`,
    name: `${plot.name}-B`,
    pts: splitParts[1],
    color: PLOT_COLORS[(idx + 1) % PLOT_COLORS.length],
    locked: false,
  };
  state.plots.splice(idx, 1, pA, pB);
  state.selectedPlotId = pA.id;
  state.batwaraPts = [];
  persistProject();
  renderAll();
  showToast(`Split into ${pA.name} and ${pB.name}.`);
}

// Canvas pointer events
let dragMode = null; // null | 'pan' | 'vertex' | 'sheet'
let dragStart = { x: 0, y: 0 };
let viewStart = { x: 0, y: 0 };
let sheetStart = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => {
  state.lastActionAt = Date.now();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const rawW = screenToWorld(sx, sy);
  const wp = maybeSnap(rawW);

  if (e.button === 2) {
    // Right-click undo last vertex
    if (state.tool === 'draw' && state.drawPts.length) {
      state.drawPts.pop();
      drawCanvas();
    } else if (state.tool === 'measure' && state.measurePts.length) {
      state.measurePts.pop();
      drawCanvas();
    } else if (state.tool === 'batwara' && state.batwaraPts.length) {
      state.batwaraPts.pop();
      drawCanvas();
    }
    return;
  }

  if (state.isSpaceDown || (!state.mapLoaded && e.button === 0)) {
    dragMode = 'pan';
    dragStart = { x: e.clientX, y: e.clientY };
    viewStart = { x: state.view.x, y: state.view.y };
    canvas.setPointerCapture(e.pointerId);
    return;
  }

  if (state.tool === 'pan') {
    // Hit test selected plot's vertices first
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (sel && !sel.locked && !state.options.lockCorners) {
      const thresh = 10 / state.view.zoom;
      const vIdx = sel.pts.findIndex((pt) => dist(pt, rawW) <= thresh);
      if (vIdx !== -1) {
        pushUndo();
        state.selectedVertexIdx = vIdx;
        dragMode = 'vertex';
        canvas.setPointerCapture(e.pointerId);
        drawCanvas();
        return;
      }
    }

    // Hit test plots
    const hitPlot = [...state.plots].reverse().find((p) => pointInPolygon(rawW, p.pts));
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
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
    return;
  }

  if (state.tool === 'moveSheet' && state.sheets.length) {
    dragMode = 'sheet';
    dragStart = { x: e.clientX, y: e.clientY };
    const topSheet = state.sheets[state.sheets.length - 1];
    sheetStart = { x: topSheet.offsetX || 0, y: topSheet.offsetY || 0 };
    canvas.setPointerCapture(e.pointerId);
    return;
  }

  if (state.tool === 'draw' || state.maujaBoundaryMode) {
    // Clicking near first vertex closes polygon
    if (state.drawPts.length >= 3 && dist(wp, state.drawPts[0]) < 14 / state.view.zoom) {
      finishDraw();
      return;
    }
    state.drawPts.push(wp);
    drawCanvas();
    return;
  }

  if (state.tool === 'autodetect') {
    const vPlots = getAllVectorPlots();
    const hit = [...vPlots].reverse().find((v) => pointInPolygon(rawW, v.pts));
    if (hit) {
      addPlot(hit.pts, hit.name, hit.color);
    } else {
      showToast('Click inside a vector plot boundary to auto-detect it.');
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
      if (parts) {
        runBatwaraSplit(sel, parts);
      } else {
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

  if (dragMode === 'pan') {
    state.view.x = viewStart.x + (e.clientX - dragStart.x);
    state.view.y = viewStart.y + (e.clientY - dragStart.y);
    drawCanvas();
  } else if (dragMode === 'vertex') {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (sel && state.selectedVertexIdx != null) {
      sel.pts[state.selectedVertexIdx] = { x: state.pointerWorld.x, y: state.pointerWorld.y };
      renderPlotsList();
      drawCanvas();
    }
  } else if (dragMode === 'sheet' && state.sheets.length) {
    const topSheet = state.sheets[state.sheets.length - 1];
    topSheet.offsetX = sheetStart.x + (e.clientX - dragStart.x) / state.view.zoom;
    topSheet.offsetY = sheetStart.y + (e.clientY - dragStart.y) / state.view.zoom;
    drawCanvas();
  } else if (state.drawPts.length || state.measurePts.length || state.batwaraPts.length) {
    drawCanvas();
  }

  updateLoupe(sx, sy);
});

canvas.addEventListener('pointerup', () => {
  if (dragMode === 'vertex' || dragMode === 'sheet') {
    persistProject();
  }
  dragMode = null;
  if (state.tool === 'pan') canvas.style.cursor = 'grab';
});

canvas.addEventListener('pointerleave', () => {
  loupeCanvas.hidden = true;
});

canvas.addEventListener('dblclick', () => {
  if (state.tool === 'draw' || state.maujaBoundaryMode) {
    finishDraw();
  } else if (state.tool === 'measure') {
    state.measurePts = [];
    drawCanvas();
  } else if (state.tool === 'pan' && state.mapLoaded) {
    setZoom(state.view.zoom * 1.25);
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener(
  'wheel',
  (e) => {
    if (!state.mapLoaded) return;
    e.preventDefault();
    const factor = (e.deltaY < 0 ? 1.12 : 1 / 1.12) ** state.options.zoomSpeed;
    setZoom(state.view.zoom * factor);
  },
  { passive: false },
);

function setZoom(z) {
  state.view.zoom = Math.max(0.25, Math.min(4, z));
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
  } else if (state.sheets[0]?.kind === 'vector-example' && state.tool === 'pan') {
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
  $('gpsAccordion').hidden = !loaded;
  $('editPdfToolBtn').hidden = !loaded;
  $('maujaBoundaryWrap').hidden = !loaded;

  if (loaded) {
    $('loadedMapName').textContent = state.projectName;
  }

  // Enable/disable controls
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

  // Scale warning banner & pill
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
  renderGpsList();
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
    const o1 = new Option(l.name, l.id);
    const o2 = new Option(l.name, l.id);
    topFilter.add(o1);
    searchSel.add(o2);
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
    cb.addEventListener('change', () => {
      l.visible = cb.checked;
      drawCanvas();
    });
    const dot = document.createElement('span');
    dot.className = 'layer-dot';
    dot.style.background = l.color;
    const nm = document.createElement('span');
    nm.textContent = l.name;
    left.append(cb, dot, nm);

    const tag = document.createElement('span');
    tag.className = 'muted';
    tag.style.fontSize = '10.5px';
    tag.textContent = t(state.lang, 'asASheet');
    row.append(left, tag);
    layersList.appendChild(row);
  });

  // Quick jump chips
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

function renderPlotsList() {
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const totalSqFt = state.plots.reduce((s, p) => s + polygonAreaPx(p.pts) * ftPerPx * ftPerPx, 0);

  $('workedPlotsCountVal').textContent = String(state.plots.length);
  $('totalWorkedAreaVal').textContent =
    state.plots.length > 0 ? formatArea(totalSqFt, state.units.areaUnit, state.units, state.lang) : '—';

  const progWrap = $('maujaProgressWrap');
  if (state.maujaTargetSqFt && state.maujaTargetSqFt > 0) {
    progWrap.hidden = false;
    const pct = Math.min(100, (totalSqFt / state.maujaTargetSqFt) * 100);
    $('maujaProgressFill').style.width = `${pct.toFixed(1)}%`;
    $('maujaProgressCaption').textContent = `${pct.toFixed(1)}% of ${formatArea(state.maujaTargetSqFt, state.units.areaUnit, state.units, state.lang)}`;
  } else {
    progWrap.hidden = true;
  }

  const list = $('workedPlotsList');
  const q = ($('searchWorkedInput').value || '').trim().toLowerCase();
  const filtered = state.plots.filter((p) => !q || p.name.toLowerCase().includes(q));

  if (!filtered.length) {
    list.innerHTML = `<p class="empty-plots-hint">${t(state.lang, 'emptyPlotsHint')}</p>`;
    return;
  }

  list.innerHTML = '';
  for (const p of filtered) {
    const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
    const perimFt = polygonPerimeterPx(p.pts) * ftPerPx;
    const card = document.createElement('div');
    card.className = `plot-card${p.id === state.selectedPlotId ? ' selected' : ''}`;
    card.addEventListener('click', () => {
      state.selectedPlotId = p.id;
      renderAll();
    });

    const top = document.createElement('div');
    top.className = 'plot-card-top';
    const nameWrap = document.createElement('div');
    nameWrap.className = 'plot-card-name';
    const sw = document.createElement('span');
    sw.className = 'plot-swatch';
    sw.style.background = p.color;
    nameWrap.append(sw, document.createTextNode(`${p.locked ? '🔒 ' : ''}${p.name}`));
    const areaEl = document.createElement('span');
    areaEl.className = 'plot-card-area';
    areaEl.textContent = formatArea(sqft, state.units.areaUnit, state.units, state.lang);
    top.append(nameWrap, areaEl);

    const meta = document.createElement('div');
    meta.className = 'plot-card-meta';
    const bkd = formatCompoundBKD(sqft, state.units).bkd;
    meta.textContent = `${p.pts.length} sides · ${formatLength(perimFt, state.units.lengthUnit, state.units, state.lang)} · B·K·D ${bkd}`;

    const actions = document.createElement('div');
    actions.className = 'plot-card-actions';

    const mkBtn = (label, fn) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plot-action-btn';
      btn.textContent = label;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        fn();
      });
      return btn;
    };

    actions.append(
      mkBtn(t(state.lang, 'focus'), () => focusOnPolygon(p.pts)),
      mkBtn(p.locked ? t(state.lang, 'unlock') : t(state.lang, 'lock'), () => {
        pushUndo();
        p.locked = !p.locked;
        persistProject();
        renderAll();
      }),
      mkBtn(t(state.lang, 'rename'), () => {
        const next = prompt('Plot name:', p.name);
        if (next && next.trim()) {
          pushUndo();
          p.name = next.trim();
          persistProject();
          renderAll();
        }
      }),
      mkBtn('PNG', () => exportPlotCardPng(p, state)),
      mkBtn('✕', () => {
        pushUndo();
        state.plots = state.plots.filter((x) => x.id !== p.id);
        if (state.selectedPlotId === p.id) state.selectedPlotId = null;
        persistProject();
        renderAll();
        showToast(t(state.lang, 'plotDeleted'));
      }),
    );

    card.append(top, meta, actions);
    list.appendChild(card);
  }
}

function renderGpsList() {
  $('gpsCountMeta').textContent = `${state.gcpPoints.length} ${t(state.lang, 'points')}`;
  const list = $('gpsList');
  list.innerHTML = '';
  state.gcpPoints.forEach((g, idx) => {
    const row = document.createElement('div');
    row.className = 'gps-item';
    row.innerHTML = `<div><strong>${g.label}</strong><div class="muted">${g.lat.toFixed(5)}, ${g.lng.toFixed(5)}</div></div>`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'plot-action-btn';
    del.textContent = '✕';
    del.addEventListener('click', () => {
      state.gcpPoints.splice(idx, 1);
      persistProject();
      renderGpsList();
      drawCanvas();
    });
    row.appendChild(del);
    list.appendChild(row);
  });
}

function renderRecentProjects() {
  $('recentCountMeta').textContent = String(state.recentProjects.length);
  const list = $('recentProjectsList');
  list.innerHTML = '';
  if (!state.recentProjects.length) {
    list.innerHTML = '<div class="muted" style="font-size:11.5px;">No saved projects yet.</div>';
    return;
  }
  for (const r of state.recentProjects) {
    const item = document.createElement('div');
    item.className = 'recent-item';
    item.innerHTML = `<div><strong>${r.name}</strong><div class="muted">${r.plotCount} plots · 1:${r.scaleDenom}</div></div><span>→</span>`;
    item.addEventListener('click', () => restoreFromSnapshot(r.snapshot));
    list.appendChild(item);
  }
}

function restoreFromSnapshot(snap) {
  if (!snap) return;
  state.projectName = snap.name || 'Restored project';
  state.scaleDenom = snap.scaleDenom || 3960;
  state.scaleConfirmed = Boolean(snap.scaleConfirmed);
  if (snap.units) state.units = { ...state.units, ...snap.units };
  state.maujaTargetSqFt = snap.maujaTargetSqFt || null;
  state.boundaryLocked = Boolean(snap.boundaryLocked);
  state.maujaBoundary = snap.maujaBoundary || null;
  state.plots = snap.plots || [];
  state.gcpPoints = snap.gcpPoints || [];
  state.sheets = (snap.sheets || []).map((s) => {
    if (s.kind === 'image' && s.dataUrl) {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        s.canvas = c;
        drawCanvas();
      };
      img.src = s.dataUrl;
    }
    return s;
  });
  state.mapLoaded = state.sheets.length > 0;
  if (state.mapLoaded) fitWholeMap();
  renderAll();
  showToast(`Restored: ${state.projectName}`);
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
    quad_diag: [
      ['n', 'North side'], ['e', 'East side'],
      ['s', 'South side'], ['w', 'West side'],
      ['d', 'Diagonal NW–SE'],
    ],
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
    inp.type = 'number';
    inp.step = 'any';
    inp.min = '0';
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
  document.querySelectorAll('.calc-dim-input').forEach((inp) => {
    vals[inp.dataset.dim] = inp.value;
  });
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
    box.innerHTML = `<strong>${formatArea(res.areaSqFt, 'decimal', state.units, state.lang)}</strong> · ${formatArea(res.areaSqFt, 'katha', state.units, state.lang)}<br>${formatArea(res.areaSqFt, 'sqft', state.units, state.lang)} · B·K·D: ${bkd}`;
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
  if (!Number.isFinite(val)) {
    tbl.innerHTML = '';
    return;
  }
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
  if (!state.mapLoaded) {
    activateMap(createBlankSheet(), 'Calculator sheet');
  }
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
      const left = document.createElement('div');
      const cleanLayer = String(vp.layerName || '').replace(/\s*\([^)]*\)$/, '');
      left.innerHTML = `<strong>Plot ${vp.name}</strong> <span class="muted">(${cleanLayer})</span><div class="muted">${formatArea(sqft, state.units.areaUnit, state.units, state.lang)}</div>`;
      const right = document.createElement('div');
      right.className = 'btn-row';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn-soft btn-xs';
      renameBtn.textContent = t(state.lang, 'rename');
      renameBtn.addEventListener('click', () => {
        const next = prompt('New plot label:', vp.ref.name);
        if (next && next.trim()) {
          vp.ref.name = next.trim();
          drawCanvas();
          openEditPdfDialog();
          renderLayersAndQuickJumps();
        }
      });

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn-accent btn-xs';
      addBtn.textContent = t(state.lang, 'addToPlots');
      addBtn.addEventListener('click', () => {
        addPlot(vp.pts, vp.name, vp.color);
      });

      right.append(renameBtn, addBtn);
      row.append(left, right);
      body.appendChild(row);
    }
  }
  $('editPdfDialog').showModal();
}

// ---------- Wire Event Listeners ----------
function bindEvents() {
  window.addEventListener('resize', resizeCanvas);

  // Close dialogs
  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.closeDialog).close());
  });

  // Topbar panels toggle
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

  // Language switcher
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lang = btn.dataset.langBtn;
      applyTranslations();
    });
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
  $('menuLibraryBtn').addEventListener('click', () => {
    $('recentAccordion').open = true;
    $('recentAccordion').scrollIntoView({ behavior: 'smooth' });
  });
  $('menuCalcBtn').addEventListener('click', () => {
    $('calcAccordion').open = true;
    $('calcAccordion').scrollIntoView({ behavior: 'smooth' });
  });
  $('menuReportBtn').addEventListener('click', () => openPrintableReport(state, 'Land Measurement Report'));
  $('menuPlotOnlyBtn').addEventListener('click', () => openPrintableReport(state, 'Plot Only Sheet'));
  $('menuStartFreshBtn').addEventListener('click', startFresh);
  $('menuHelpBtn').addEventListener('click', () => $('helpDialog').showModal());
  $('helpBtn').addEventListener('click', () => $('helpDialog').showModal());

  // Boundary lock & Vector PDF
  $('boundaryLockBtn').addEventListener('click', () => {
    state.boundaryLocked = !state.boundaryLocked;
    renderAll();
    showToast(state.boundaryLocked ? 'Boundary locked.' : 'Boundary unlocked.');
  });
  $('vectorPdfBtn').addEventListener('click', async () => {
    try {
      await exportVectorPdf(state);
      showToast('Vector PDF downloaded.');
    } catch (e) {
      showToast('PDF export error: ' + e.message);
    }
  });

  // Map loaders
  $('loadA0Btn').addEventListener('click', loadA0Example);
  $('welcomeA0Btn').addEventListener('click', loadA0Example);
  $('welcomeOpenBtn').addEventListener('click', () => $('mapFileInput').click());
  $('changeMapBtn').addEventListener('click', () => $('mapFileInput').click());
  $('startFreshBtn').addEventListener('click', startFresh);
  $('blankPageBtn').addEventListener('click', () => activateMap(createBlankSheet(), 'Blank page'));
  $('addSheetBtn').addEventListener('click', () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.pdf,.jpg,.jpeg,.png,.webp';
    inp.onchange = () => {
      if (inp.files[0]) handleMapFile(inp.files[0], true);
    };
    inp.click();
  });
  $('mapFileInput').addEventListener('change', (e) => {
    if (e.target.files[0]) handleMapFile(e.target.files[0]);
    e.target.value = '';
  });

  // Dropzone drag & drop
  const dz = $('openPdfDropzone');
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('dragover');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    if (e.dataTransfer.files[0]) handleMapFile(e.dataTransfer.files[0]);
  });

  // Welcome calc link
  $('welcomeCalcLink').addEventListener('click', () => {
    $('calcAccordion').open = true;
    $('calcAccordion').scrollIntoView({ behavior: 'smooth' });
  });

  // Backup / restore
  $('backupNowBtn').addEventListener('click', () => downloadJsonBackup(state));
  $('expBackupBtn').addEventListener('click', () => downloadJsonBackup(state));
  $('restoreBackupBtn').addEventListener('click', () => $('restoreFileInput').click());
  $('restoreFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const snap = JSON.parse(await file.text());
      restoreFromSnapshot(snap);
    } catch {
      showToast('Invalid backup JSON file.');
    }
    e.target.value = '';
  });

  // Exports
  $('expExcelBtn').addEventListener('click', () => exportCsvExcel(state));
  $('expRegisterBtn').addEventListener('click', () => exportCsvExcel(state));
  $('expMapViewBtn').addEventListener('click', () => exportMapPng(canvas, state.projectName));
  $('expVectorPdfBtn').addEventListener('click', () => exportVectorPdf(state));
  $('expAreaCardBtn').addEventListener('click', () => {
    const p = state.plots.find((x) => x.id === state.selectedPlotId);
    if (p) exportPlotCardPng(p, state);
  });
  $('expCalcReportBtn').addEventListener('click', () => openPrintableReport(state, 'Calculation Report'));
  $('expLandReportBtn').addEventListener('click', () => openPrintableReport(state, 'Land Measurement Report'));
  $('expPlotOnlyBtn').addEventListener('click', () => openPrintableReport(state, 'Plot Only Sheet'));

  // Undo/redo/delete
  $('undoBtn').addEventListener('click', undo);
  $('redoBtn').addEventListener('click', redo);
  $('deletePlotBtn').addEventListener('click', () => {
    if (!state.selectedPlotId) return;
    pushUndo();
    state.plots = state.plots.filter((p) => p.id !== state.selectedPlotId);
    state.selectedPlotId = null;
    persistProject();
    renderAll();
    showToast(t(state.lang, 'plotDeleted'));
  });

  // Zoom & rotation
  $('zoomOutBtn').addEventListener('click', () => setZoom(state.view.zoom / 1.2));
  $('zoomInBtn').addEventListener('click', () => setZoom(state.view.zoom * 1.2));
  $('zoomSlider').addEventListener('input', (e) => setZoom(Number(e.target.value) / 100));
  $('zoomInput').addEventListener('change', (e) => setZoom(Number(e.target.value) / 100));
  $('fitMapBtn').addEventListener('click', fitWholeMap);
  $('rotLeftBtn').addEventListener('click', () => {
    state.view.rotation -= 15;
    syncZoomControls();
    drawCanvas();
  });
  $('rotRightBtn').addEventListener('click', () => {
    state.view.rotation += 15;
    syncZoomControls();
    drawCanvas();
  });
  $('rotSlider').addEventListener('input', (e) => {
    state.view.rotation = Number(e.target.value);
    drawCanvas();
  });

  // Layer filters & find plot
  $('topLayerFilter').addEventListener('change', (e) => {
    state.layerFilter = e.target.value;
    renderLayersAndQuickJumps();
    drawCanvas();
  });
  $('searchLayerSelect').addEventListener('change', (e) => {
    state.layerFilter = e.target.value;
    renderLayersAndQuickJumps();
    drawCanvas();
  });
  $('topFindBtn').addEventListener('click', () => findPlotByQuery($('topFindInput').value));
  $('topFindInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') findPlotByQuery($('topFindInput').value);
  });
  $('sidebarFindBtn').addEventListener('click', () => findPlotByQuery($('sidebarFindInput').value));
  $('sidebarFindInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') findPlotByQuery($('sidebarFindInput').value);
  });

  // Tool strip buttons
  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tool = btn.dataset.tool;
      setTool(tool);
      if (tool === 'batwara' && state.selectedPlotId) {
        $('batwaraDialog').showModal();
      }
    });
  });
  $('editPdfToolBtn').addEventListener('click', openEditPdfDialog);

  // Batwara ratio dialog
  $('batwaraRatioRange').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    $('batwaraRatioVal').textContent = `${v}% / ${100 - v}%`;
  });
  $('applyBatwaraRatioBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) return;
    const ratio = Number($('batwaraRatioRange').value) / 100;
    const parts = splitPolygonByRatio(sel.pts, ratio);
    if (parts) {
      runBatwaraSplit(sel, parts);
      $('batwaraDialog').close();
    }
  });

  // Scale banner & dialog
  $('bannerGotItBtn').addEventListener('click', () => {
    state.scaleBannerDismissed = true;
    $('scaleWarningBanner').hidden = true;
  });
  const openScaleDlg = () => {
    $('directScaleInput').value = state.scaleDenom;
    $('calPxInput').value = '';
    $('calRealInput').value = '';
    $('scaleDialog').showModal();
  };
  $('bannerCalibrateBtn').addEventListener('click', openScaleDlg);
  $('calibrateScaleBtn').addEventListener('click', openScaleDlg);
  $('customScaleBtn').addEventListener('click', openScaleDlg);
  $('knownAreaScaleBtn').addEventListener('click', openScaleDlg);
  $('scalePresetSelect').addEventListener('change', (e) => {
    if (e.target.value === 'custom') {
      openScaleDlg();
      return;
    }
    pushUndo();
    state.scaleDenom = Number(e.target.value);
    state.scaleConfirmed = true;
    persistProject();
    renderAll();
    showToast(t(state.lang, 'calibrateApplied', { scale: state.scaleDenom }));
  });
  $('applyScaleBtn').addEventListener('click', () => {
    const px = parseFloat($('calPxInput').value);
    const realFt = parseFloat($('calRealInput').value);
    pushUndo();
    if (px > 0 && realFt > 0) {
      // realCm / sheetCm
      const realCm = realFt * 30.48;
      const sheetCm = px / PX_PER_CM;
      state.scaleDenom = Math.max(1, Math.round(realCm / sheetCm));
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
    btn.type = 'button';
    btn.className = 'color-swatch';
    btn.title = sw.label;
    btn.style.background = sw.color;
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
  $('fadeTextSelect').addEventListener('change', (e) => {
    if (state.sheets[0]) state.sheets[0].fadeText = e.target.value;
    drawCanvas();
  });
  $('mapOnlyCheck').addEventListener('change', (e) => {
    if (state.sheets[0]) state.sheets[0].mapOnly = e.target.checked;
    drawCanvas();
  });

  // Units
  $('lengthUnitSelect').addEventListener('change', (e) => {
    state.units.lengthUnit = e.target.value;
    renderAll();
  });
  $('areaUnitSelect').addEventListener('change', (e) => {
    state.units.areaUnit = e.target.value;
    $('workedAreaUnitSelect').value = e.target.value;
    renderAll();
  });
  $('workedAreaUnitSelect').addEventListener('change', (e) => {
    state.units.areaUnit = e.target.value;
    $('areaUnitSelect').value = e.target.value;
    renderAll();
  });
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

  // Calculator tabs & controls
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
    if (val > 0) {
      state.maujaTargetSqFt = areaToSqFt(val, unit, state.units);
      persistProject();
      renderPlotsList();
    }
    $('maujaDialog').close();
  });
  $('measureMaujaBtn').addEventListener('click', () => {
    setTool('draw');
    state.maujaBoundaryMode = true;
    setStatus('Click corners of the Mauja boundary. Double-click or press Enter to lock.');
  });

  // GPS
  $('addGcpBtn').addEventListener('click', () => $('gpsDialog').showModal());
  $('applyGcpBtn').addEventListener('click', () => {
    const lat = parseFloat($('gcpLatInput').value);
    const lng = parseFloat($('gcpLngInput').value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const b = getPrimaryBounds();
    state.gcpPoints.push({
      label: ($('gcpLabelInput').value || '').trim() || `GCP-${state.gcpPoints.length + 1}`,
      note: ($('gcpNoteInput').value || '').trim(),
      lat,
      lng,
      x: b.w * 0.5 + (Math.random() - 0.5) * 140,
      y: b.h * 0.5 + (Math.random() - 0.5) * 140,
    });
    $('gpsDialog').close();
    persistProject();
    renderGpsList();
    drawCanvas();
  });

  // Status strip options
  $('showLabelsCheck').addEventListener('change', (e) => {
    state.options.labels = e.target.checked;
    drawCanvas();
  });
  $('showSideLengthsCheck').addEventListener('change', (e) => {
    state.options.sideLengths = e.target.checked;
    drawCanvas();
  });
  $('cornerNamesSelect').addEventListener('change', (e) => {
    state.options.cornerNames = e.target.value;
    drawCanvas();
  });
  $('zoomSpeedRange').addEventListener('input', (e) => {
    state.options.zoomSpeed = Number(e.target.value);
    $('zoomSpeedLabel').textContent = `${state.options.zoomSpeed.toFixed(1)}×`;
  });
  $('snapModeSelect').addEventListener('change', (e) => {
    state.options.snap = e.target.value;
  });
  $('pointerColorInput').addEventListener('input', (e) => {
    state.options.pointerColor = e.target.value;
    drawCanvas();
  });
  $('magnifierCheck').addEventListener('change', (e) => {
    state.options.magnifier = e.target.checked;
    if (!e.target.checked) loupeCanvas.hidden = true;
  });
  $('lockCornersCheck').addEventListener('change', (e) => {
    state.options.lockCorners = e.target.checked;
  });
  $('overviewCheck').addEventListener('change', (e) => {
    state.options.overview = e.target.checked;
    overviewCanvas.hidden = !e.target.checked;
    if (e.target.checked) drawOverview();
  });

  $('searchWorkedInput').addEventListener('input', renderPlotsList);

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if (e.code === 'Space') {
      state.isSpaceDown = true;
      canvas.style.cursor = 'grab';
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }

    const k = e.key.toLowerCase();
    if (k === 'v') setTool('pan');
    else if (k === 'd' && state.mapLoaded) setTool('draw');
    else if (k === 'a' && state.mapLoaded) setTool('autodetect');
    else if (k === 'r' && state.mapLoaded) setTool('measure');
    else if (k === 'c' && state.selectedPlotId) setTool('batwara');
    else if (k === 'f' || k === '0') fitWholeMap();
    else if (k === 'l') {
      state.options.labels = !state.options.labels;
      $('showLabelsCheck').checked = state.options.labels;
      drawCanvas();
    } else if (e.key === '+' || e.key === '=') setZoom(state.view.zoom * 1.2);
    else if (e.key === '-') setZoom(state.view.zoom / 1.2);
    else if (e.key === 'Escape') setTool('pan');
    else if (e.key === 'Enter' && (state.tool === 'draw' || state.maujaBoundaryMode)) finishDraw();
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.tool === 'draw' && state.drawPts.length) {
        state.drawPts.pop();
        drawCanvas();
      } else if (state.selectedPlotId) {
        const sel = state.plots.find((p) => p.id === state.selectedPlotId);
        if (sel && state.selectedVertexIdx != null && sel.pts.length > 3) {
          pushUndo();
          sel.pts.splice(state.selectedVertexIdx, 1);
          state.selectedVertexIdx = null;
          persistProject();
          renderAll();
        }
      }
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const sel = state.plots.find((p) => p.id === state.selectedPlotId);
      if (sel && state.selectedVertexIdx != null && !sel.locked && !state.options.lockCorners) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const pt = sel.pts[state.selectedVertexIdx];
        if (e.key === 'ArrowUp') pt.y -= step;
        if (e.key === 'ArrowDown') pt.y += step;
        if (e.key === 'ArrowLeft') pt.x -= step;
        if (e.key === 'ArrowRight') pt.x += step;
        renderPlotsList();
        drawCanvas();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      state.isSpaceDown = false;
      canvas.style.cursor = state.tool === 'pan' ? 'grab' : 'crosshair';
    }
  });
}

// Initialize
updateUnitSelectors();
bindEvents();
resizeCanvas();
applyTranslations();
