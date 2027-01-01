// Pure geometry engines for RS→SS reconciliation, offset polygons, modify transforms, mauja outline, and boundary checks

import {
  polygonAreaPx,
  polygonBounds,
  polygonCentroid,
  intersectPolygonComponents,
  mergePolygonsHull,
  splitPolygonByRatio,
  feetPerPixelFromScale,
  dist,
} from './geometry.js';
import { sqFtToArea, areaToSqFt } from './units.js';

function bboxesOverlap(a, b, pad = 0) {
  return !(
    a.maxX + pad < b.minX ||
    b.maxX + pad < a.minX ||
    a.maxY + pad < b.minY ||
    b.maxY + pad < a.minY
  );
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
      const interA = intersectPolygonComponents(rs.pts, ss.p.pts)
        .reduce((sum, piece) => sum + polygonAreaPx(piece), 0);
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
      ssMatches: matches.map((m) => ({ name: m.name, pts: m.pts })),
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
      const components = intersectPolygonComponents(plots[i].pts, plots[j].pts);
      const aPx = components.reduce((sum, piece) => sum + polygonAreaPx(piece), 0);
      if (aPx > 2) {
        overlaps.push({
          a: plots[i].name,
          b: plots[j].name,
          sqft: aPx * ftPerPx * ftPerPx,
          poly: components[0],
          components,
        });
      }
    }
  }
  const totalPlotsSqFt = plots.reduce((s, p) => s + polygonAreaPx(p.pts) * ftPerPx * ftPerPx, 0);
  const maujaSqFt = maujaBoundary ? polygonAreaPx(maujaBoundary) * ftPerPx * ftPerPx : null;
  const uncoveredSqFt = maujaSqFt != null ? Math.max(0, maujaSqFt - totalPlotsSqFt) : null;
  return { overlaps, totalPlotsSqFt, maujaSqFt, uncoveredSqFt };
}

// Closest point on segment AB to point P
export function closestPointOnSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return { x: a.x, y: a.y };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

// Proximity "Align to red" strategy: snap each blue SS vertex to the closest red RS vertex or edge
// within maxDistPx so blue boundaries align closely onto red RS lines (prefers vertex snap when very close).
export function alignBlueToRedApprox(rsPlots, ssPlots, maxDistPx = 28) {
  const redVerts = [];
  const redSegs = [];
  for (const rp of rsPlots || []) {
    const pts = rp.pts || [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      redVerts.push(a);
      redSegs.push([a, b]);
    }
  }
  if (!redVerts.length) return { plots: ssPlots || [], snappedVertices: 0, totalVertices: 0 };

  let snappedVertices = 0;
  let totalVertices = 0;

  const aligned = (ssPlots || []).map((sp) => {
    const newPts = (sp.pts || []).map((pt) => {
      totalVertices++;
      // 1. Check closest red corner first (within slightly tighter corner snap radius)
      let best = null;
      let bestD = maxDistPx * 1.15;
      for (const rv of redVerts) {
        const d = dist(pt, rv);
        if (d < bestD) {
          bestD = d;
          best = rv;
        }
      }
      // 2. Also check closest point on any red boundary segment
      if (!best) {
        bestD = maxDistPx;
        for (const [a, b] of redSegs) {
          const cp = closestPointOnSegment(pt, a, b);
          const d = dist(pt, cp);
          if (d < bestD) {
            bestD = d;
            best = cp;
          }
        }
      }
      if (best) {
        snappedVertices++;
        return { x: best.x, y: best.y };
      }
      return { x: pt.x, y: pt.y };
    });
    return { ...sp, pts: newPts, bbox: polygonBounds(newPts) };
  });

  return { plots: aligned, snappedVertices, totalVertices };
}

// Rakba-driven Excel Mapping geometry adjustment planner:
// Matches each RS plot's map Rakba (decimal) to its Excel recorded Rakba.
// - |mapDec - excelDec| <= toleranceDec (default 1.0 decimal): Matched
// - mapDec - excelDec > toleranceDec: adjust into an adjacent deficit neighbor (mapDec < excelDec),
//   or create a split-off parcel ("<plot>-Extra") for the excess area!
// - mapDec - excelDec < -toleranceDec: flag Borrow / Merge with closest surplus neighbor.
export function planExcelRakbaAdjustments(
  rsPlots,
  excelRows,
  plotCol,
  rakbaCol,
  rakbaUnit,
  scaleDenom,
  unitCfg,
  toleranceDec = 0.99,
) {
  const ftPerPx = feetPerPixelFromScale(scaleDenom);
  const excelMap = new Map();
  for (const r of excelRows || []) {
    const key = String(r[plotCol] ?? '').trim().toLowerCase();
    const val = parseFloat(String(r[rakbaCol] ?? '').replace(/[^0-9.]/g, ''));
    if (key && val > 0) {
      const sqft = areaToSqFt(val, rakbaUnit || 'decimal', unitCfg);
      excelMap.set(key, sqFtToArea(sqft, 'decimal', unitCfg));
    }
  }

  const matched = [];
  for (const p of rsPlots || []) {
    const key = String(p.name || '').trim().toLowerCase();
    if (!excelMap.has(key)) continue;
    const mapDec = sqFtToArea(polygonAreaPx(p.pts) * ftPerPx * ftPerPx, 'decimal', unitCfg);
    const excelDec = excelMap.get(key);
    const deltaDec = mapDec - excelDec;
    const deltaPct = excelDec > 0 ? (deltaDec / excelDec) * 100 : 0;
    matched.push({
      plot: p,
      name: p.name,
      bbox: p.bbox || polygonBounds(p.pts),
      mapDec,
      excelDec,
      deltaDec,
      deltaPct,
      exceedsGuardrail: Math.abs(deltaDec) > 0.99 || Math.abs(deltaPct) > 5,
    });
  }

  const actions = [];
  for (const item of matched) {
    const d = item.deltaDec;
    const pctStr = `${item.deltaPct >= 0 ? '+' : ''}${item.deltaPct.toFixed(1)}%`;
    if (Math.abs(d) <= toleranceDec) {
      actions.push({
        name: item.name,
        mapDec: item.mapDec,
        excelDec: item.excelDec,
        deltaDec: d,
        deltaPct: item.deltaPct,
        exceedsGuardrail: item.exceedsGuardrail,
        action: 'Matched',
        neighbor: '',
        detail: `Within ±${toleranceDec} dec (${pctStr})`,
        adjustedPts: null,
        extraPts: null,
      });
      continue;
    }

    if (d > toleranceDec) {
      // Find adjacent/closest neighbor whose map Rakba is LESS than Excel Rakba (deficit)
      const deficitNeighbor = matched.find(
        (n) =>
          n.name !== item.name &&
          n.deltaDec < -0.05 &&
          bboxesOverlap(item.bbox, n.bbox, 16),
      );
      const keepRatio = Math.max(0.1, Math.min(0.95, item.excelDec / Math.max(0.01, item.mapDec)));
      const parts = splitPolygonByRatio(item.plot.pts, keepRatio);
      if (deficitNeighbor) {
        const transfer = Math.min(d, -deficitNeighbor.deltaDec);
        actions.push({
          name: item.name,
          mapDec: item.mapDec,
          excelDec: item.excelDec,
          deltaDec: d,
          deltaPct: item.deltaPct,
          exceedsGuardrail: item.exceedsGuardrail,
          action: 'Adjust neighbor',
          neighbor: deficitNeighbor.name,
          detail: `Shift ${transfer.toFixed(2)} dec to RS ${deficitNeighbor.name} (${pctStr})`,
          adjustedPts: parts ? parts[0] : item.plot.pts,
          extraPts: parts ? parts[1] : null,
        });
      } else {
        actions.push({
          name: item.name,
          mapDec: item.mapDec,
          excelDec: item.excelDec,
          deltaDec: d,
          deltaPct: item.deltaPct,
          exceedsGuardrail: item.exceedsGuardrail,
          action: 'Create split plot',
          neighbor: '',
          detail: `Split off ${d.toFixed(2)} dec as ${item.name}-Extra (${pctStr})`,
          adjustedPts: parts ? parts[0] : item.plot.pts,
          extraPts: parts ? parts[1] : null,
        });
      }
    } else {
      const surplusNeighbor = matched.find(
        (n) =>
          n.name !== item.name &&
          n.deltaDec > 0.05 &&
          bboxesOverlap(item.bbox, n.bbox, 16),
      );
      actions.push({
        name: item.name,
        mapDec: item.mapDec,
        excelDec: item.excelDec,
        deltaDec: d,
        deltaPct: item.deltaPct,
        exceedsGuardrail: item.exceedsGuardrail,
        action: surplusNeighbor ? 'Borrow / Merge' : 'Shortfall',
        neighbor: surplusNeighbor ? surplusNeighbor.name : '',
        detail: surplusNeighbor
          ? `Deficit ${Math.abs(d).toFixed(2)} dec · borrow from RS ${surplusNeighbor.name} (${pctStr})`
          : `Short by ${Math.abs(d).toFixed(2)} dec (no surplus neighbor, ${pctStr})`,
        adjustedPts: null,
        extraPts: null,
      });
    }
  }

  return actions;
}

// Endpoint-pair Align Blue to Red transform (similarity or rigid translation + rotation).
// Maps Blue anchor pair (b1 -> b2) onto Red reference anchor pair (r1 -> r2) without mutating sources.
export function computeEndpointPairTransform(b1, b2, r1, r2, { allowScale = false } = {}) {
  if (!b1 || !b2 || !r1 || !r2) return null;
  const bdx = b2.x - b1.x;
  const bdy = b2.y - b1.y;
  const rdx = r2.x - r1.x;
  const rdy = r2.y - r1.y;
  const bLen = Math.hypot(bdx, bdy);
  const rLen = Math.hypot(rdx, rdy);
  if (bLen < 1e-3 || rLen < 1e-3) return null;

  const angleRad = Math.atan2(rdy, rdx) - Math.atan2(bdy, bdx);
  const scale = allowScale ? Math.max(0.25, Math.min(4, rLen / bLen)) : 1;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  const apply = (pt) => {
    const ox = pt.x - b1.x;
    const oy = pt.y - b1.y;
    return {
      x: r1.x + (ox * cos - oy * sin) * scale,
      y: r1.y + (ox * sin + oy * cos) * scale,
    };
  };

  return {
    b1: { ...b1 },
    b2: { ...b2 },
    r1: { ...r1 },
    r2: { ...r2 },
    dx: r1.x - b1.x,
    dy: r1.y - b1.y,
    angleRad,
    angleDeg: (angleRad * 180) / Math.PI,
    scale,
    apply,
  };
}

export function applyTransformToPolygons(plots, transform) {
  if (!transform || typeof transform.apply !== 'function') return [];
  return (plots || []).map((p) => {
    const pts = (p.pts || []).map(transform.apply);
    return { ...p, pts, bbox: polygonBounds(pts) };
  });
}

// Match Excel rows where SS Plot is blank by closest map Rakba within the available SS polygons.
export function matchBlankSsRowsByRakba(
  excelRows,
  { rsPlotCol, ssPlotCol, ssRakbaCol },
  ssPlots,
  rakbaUnit,
  scaleDenom,
  unitCfg,
) {
  if (!ssRakbaCol || !ssPlots?.length) return [];
  const ftPerPx = feetPerPixelFromScale(scaleDenom);
  const used = new Set();
  const ssEntries = ssPlots.map((p, idx) => ({
    idx,
    name: p.name,
    pts: p.pts,
    mapDec: sqFtToArea(polygonAreaPx(p.pts) * ftPerPx * ftPerPx, 'decimal', unitCfg),
  }));

  const matches = [];
  for (const r of excelRows || []) {
    const ssId = String(r[ssPlotCol] ?? '').trim();
    const rawRakba = parseFloat(String(r[ssRakbaCol] ?? '').replace(/[^0-9.]/g, ''));
    if (ssId || !(rawRakba > 0)) continue;
    const targetDec = sqFtToArea(areaToSqFt(rawRakba, rakbaUnit || 'decimal', unitCfg), 'decimal', unitCfg);
    let best = null;
    let bestDiff = Infinity;
    for (const s of ssEntries) {
      if (used.has(s.idx)) continue;
      const diff = Math.abs(s.mapDec - targetDec);
      if (diff < bestDiff) { bestDiff = diff; best = s; }
    }
    if (best) {
      used.add(best.idx);
      const pct = targetDec > 0 ? ((best.mapDec - targetDec) / targetDec) * 100 : 0;
      matches.push({
        rsName: String(r[rsPlotCol] ?? '—').trim() || '—',
        matchedSs: best.name,
        targetDec,
        mapDec: best.mapDec,
        deltaDec: best.mapDec - targetDec,
        deltaPct: pct,
        exceedsGuardrail: Math.abs(best.mapDec - targetDec) > 0.99 || Math.abs(pct) > 5,
        pts: best.pts,
      });
    }
  }
  return matches;
}
