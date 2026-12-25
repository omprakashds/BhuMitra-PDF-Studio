// Pure geometry engines for RS→SS reconciliation, offset polygons, modify transforms, mauja outline, and boundary checks

import {
  polygonAreaPx,
  polygonBounds,
  polygonCentroid,
  intersectPolygons,
  mergePolygonsHull,
  feetPerPixelFromScale,
} from './geometry.js';
import { sqFtToArea } from './units.js';

function bboxesOverlap(a, b) {
  return !(a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY);
}

// Reconcile RS (red) layer polygons against SS (blue) layer polygons
export function reconcileLayers(rsPlots, ssPlots, scaleDenom, unitCfg, limit = 150) {
  const ftPerPx = feetPerPixelFromScale(scaleDenom);
  const ssWithBox = (ssPlots || []).map((p) => ({ p, bb: p.bbox || polygonBounds(p.pts), area: polygonAreaPx(p.pts) }));
  const items = [];

  for (const rs of (rsPlots || []).slice(0, limit)) {
    const rsBB = rs.bbox || polygonBounds(rs.pts);
    const rsArea = polygonAreaPx(rs.pts);
    if (rsArea <= 1) continue;

    const matches = [];
    for (const ss of ssWithBox) {
      if (!bboxesOverlap(rsBB, ss.bb)) continue;
      const inter = intersectPolygons(rs.pts, ss.p.pts);
      const interA = polygonAreaPx(inter);
      if (interA > rsArea * 0.08 || (ss.area > 0 && interA > ss.area * 0.08)) {
        matches.push({ name: ss.p.name, areaPx: ss.area, overlapPx: interA, pts: ss.p.pts });
      }
    }

    let category = 'Conflict';
    if (matches.length === 1) {
      const ratio = matches[0].overlapPx / Math.max(1, rsArea);
      const ssRatio = matches[0].overlapPx / Math.max(1, matches[0].areaPx);
      if (ratio > 0.85 && ssRatio > 0.85) category = 'Unchanged';
      else if (ratio > 0.6 && ssRatio > 0.6) category = 'One to one';
      else if (ssRatio < 0.5) category = 'Merger';
      else category = 'One to one';
    } else if (matches.length >= 2) {
      const sumSS = matches.reduce((s, m) => s + m.overlapPx, 0);
      category = sumSS >= rsArea * 0.7 ? 'Subdivision' : 'Merger';
    }

    const rsSqFt = rsArea * ftPerPx * ftPerPx;
    const ssSqFt = matches.reduce((s, m) => s + m.areaPx, 0) * ftPerPx * ftPerPx;

    items.push({
      id: `rec-${rs.name}-${items.length}`,
      rsName: rs.name,
      rsPts: rs.pts,
      rsDec: sqFtToArea(rsSqFt, 'decimal', unitCfg),
      ssNames: matches.map((m) => m.name),
      ssDec: sqFtToArea(ssSqFt, 'decimal', unitCfg),
      category,
      decision: 'Review match',
      note: '',
      include: true,
    });
  }

  return items;
}

// Offset polygon inward (negative deltaPx) or outward (positive deltaPx) from centroid
export function offsetPolygonRadial(pts, deltaPx) {
  if (!pts || pts.length < 3) return pts;
  const c = polygonCentroid(pts);
  return pts.map((p) => {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return { x: p.x, y: p.y };
    const nextLen = Math.max(4, len + deltaPx);
    const s = nextLen / len;
    return { x: c.x + dx * s, y: c.y + dy * s };
  });
}

// Apply geometric Modify operations to a polygon (distances in px, angles in degrees)
export function transformPolygon(pts, op, params = {}) {
  if (!pts || pts.length < 3) return pts;
  const c = polygonCentroid(pts);
  if (op === 'move' || op === 'copy') {
    const dx = Number(params.dx) || 0;
    const dy = -(Number(params.dy) || 0); // +up is -y on screen
    return pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  }
  if (op === 'rotate') {
    const rad = ((Number(params.angle) || 0) * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    return pts.map((p) => {
      const ox = p.x - c.x, oy = p.y - c.y;
      return { x: c.x + ox * cos - oy * sin, y: c.y + ox * sin + oy * cos };
    });
  }
  if (op === 'scale') {
    const f = Math.max(0.1, Number(params.factor) || 1);
    return pts.map((p) => ({ x: c.x + (p.x - c.x) * f, y: c.y + (p.y - c.y) * f }));
  }
  if (op === 'mirror') {
    return pts.map((p) => ({ x: c.x - (p.x - c.x), y: p.y }));
  }
  if (op === 'shiftEdge') {
    const dx = Number(params.dx) || 0;
    const dy = -(Number(params.dy) || 0);
    const out = pts.map((p) => ({ x: p.x, y: p.y }));
    const i = Math.max(0, Math.min(pts.length - 1, Number(params.edgeIdx) || 0));
    const j = (i + 1) % pts.length;
    out[i].x += dx; out[i].y += dy;
    out[j].x += dx; out[j].y += dy;
    return out;
  }
  return pts.map((p) => ({ x: p.x, y: p.y }));
}

// Compute outer mauja outline candidates (one per visible layer + combined hull)
export function detectMaujaOutlines(layers, savedPlots = [], mode = 'separate') {
  const candidates = [];
  if (mode === 'saved') {
    if (savedPlots.length) {
      candidates.push({
        label: `Saved plots (${savedPlots.length})`,
        pts: mergePolygonsHull(savedPlots.map((p) => p.pts)),
      });
    }
    return candidates;
  }
  const visibleLayers = (layers || []).filter((l) => l.visible !== false && l.plots?.length);
  if (mode === 'combined' && visibleLayers.length) {
    const allPts = visibleLayers.flatMap((l) => l.plots.map((p) => p.pts));
    candidates.push({
      label: `Combined (${visibleLayers.length} layers)`,
      pts: mergePolygonsHull(allPts),
    });
    return candidates;
  }
  for (const l of visibleLayers) {
    candidates.push({
      label: `${l.name} (${l.plots.length} plots)`,
      pts: mergePolygonsHull(l.plots.map((p) => p.pts)),
    });
  }
  return candidates;
}

// Check all saved plots for overlaps and uncovered area vs optional locked Mauja outline
export function checkBoundariesReport(plots, maujaBoundary, scaleDenom) {
  const ftPerPx = feetPerPixelFromScale(scaleDenom);
  const overlaps = [];
  for (let i = 0; i < plots.length; i++) {
    const bi = polygonBounds(plots[i].pts);
    for (let j = i + 1; j < plots.length; j++) {
      const bj = polygonBounds(plots[j].pts);
      if (!bboxesOverlap(bi, bj)) continue;
      const inter = intersectPolygons(plots[i].pts, plots[j].pts);
      const aPx = polygonAreaPx(inter);
      if (aPx > 2) {
        overlaps.push({
          a: plots[i].name,
          b: plots[j].name,
          sqft: aPx * ftPerPx * ftPerPx,
          poly: inter,
        });
      }
    }
  }
  const totalPlotsSqFt = plots.reduce((s, p) => s + polygonAreaPx(p.pts) * ftPerPx * ftPerPx, 0);
  const maujaSqFt = maujaBoundary ? polygonAreaPx(maujaBoundary) * ftPerPx * ftPerPx : null;
  const uncoveredSqFt = maujaSqFt != null ? Math.max(0, maujaSqFt - totalPlotsSqFt) : null;
  return { overlaps, totalPlotsSqFt, maujaSqFt, uncoveredSqFt };
}
