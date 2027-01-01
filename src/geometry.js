// 2D geometry helpers: polygon area, centroid, hit testing, Batwara clipping, snapping

export function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function polygonAreaPx(pts) {
  if (!pts || pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonPerimeterPx(pts) {
  if (!pts || pts.length < 2) return 0;
  let p = 0;
  for (let i = 0; i < pts.length; i++) {
    p += dist(pts[i], pts[(i + 1) % pts.length]);
  }
  return p;
}

export function polygonCentroid(pts) {
  if (!pts || pts.length === 0) return { x: 0, y: 0 };
  if (pts.length < 3) {
    return {
      x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
      y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
    };
  }
  let cx = 0, cy = 0, twiceA = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const cross = a.x * b.y - b.x * a.y;
    twiceA += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(twiceA) < 1e-6) {
    return {
      x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
      y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
    };
  }
  return { x: cx / (3 * twiceA), y: cy / (3 * twiceA) };
}

export function polygonBounds(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

export function pointInPolygon(pt, pts) {
  if (!pts || pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Clip a polygon by a half-plane defined by directed line A -> B (keeps left or right side)
export function clipPolygonByLine(pts, a, b, keepPositive = true) {
  if (!pts || pts.length < 3) return [];
  const side = (p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const inside = (p) => (keepPositive ? side(p) >= -1e-6 : side(p) <= 1e-6);

  const intersect = (p1, p2) => {
    const d1 = side(p1);
    const d2 = side(p2);
    const denom = d1 - d2;
    if (Math.abs(denom) < 1e-9) return { x: p1.x, y: p1.y };
    const t = d1 / denom;
    return {
      x: p1.x + t * (p2.x - p1.x),
      y: p1.y + t * (p2.y - p1.y),
    };
  };

  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    const prev = pts[(i + pts.length - 1) % pts.length];
    const curIn = inside(cur);
    const prevIn = inside(prev);
    if (curIn) {
      if (!prevIn) out.push(intersect(prev, cur));
      out.push({ x: cur.x, y: cur.y });
    } else if (prevIn) {
      out.push(intersect(prev, cur));
    }
  }

  // Deduplicate near-identical adjacent points
  const clean = [];
  for (const p of out) {
    if (!clean.length || dist(clean[clean.length - 1], p) > 0.25) {
      clean.push(p);
    }
  }
  if (clean.length > 2 && dist(clean[0], clean[clean.length - 1]) <= 0.25) {
    clean.pop();
  }
  return clean;
}

// Split a polygon by a line passing through A and B into 2 non-trivial polygons
export function splitPolygonByLine(pts, a, b) {
  const part1 = clipPolygonByLine(pts, a, b, true);
  const part2 = clipPolygonByLine(pts, a, b, false);
  if (part1.length >= 3 && part2.length >= 3 && polygonAreaPx(part1) > 1 && polygonAreaPx(part2) > 1) {
    return [part1, part2];
  }
  return null;
}

// Split a polygon vertically/horizontally to achieve target ratio (0 < ratio < 1) using binary search.
// axis: 'auto' | 'horizontal' | 'vertical'
export function splitPolygonByRatio(pts, ratio = 0.5, axis = 'auto') {
  const b = polygonBounds(pts);
  const total = polygonAreaPx(pts);
  if (total <= 1) return null;
  const horizontal = axis === 'horizontal' ? true : axis === 'vertical' ? false : b.h > b.w * 1.15;
  const target = total * Math.max(0.02, Math.min(0.98, ratio));
  let lo = horizontal ? b.minY : b.minX;
  let hi = horizontal ? b.maxY : b.maxX;
  let best = null;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const p1 = horizontal ? { x: b.minX - 10, y: mid } : { x: mid, y: b.minY - 10 };
    const p2 = horizontal ? { x: b.maxX + 10, y: mid } : { x: mid, y: b.maxY + 10 };
    const left = clipPolygonByLine(pts, p1, p2, true);
    const areaL = polygonAreaPx(left);
    best = [p1, p2];
    if (areaL < target) {
      if (horizontal) hi = mid;
      else lo = mid;
    } else {
      if (horizontal) lo = mid;
      else hi = mid;
    }
  }
  return best ? splitPolygonByLine(pts, best[0], best[1]) : null;
}

export function cornerName(idx) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (idx < 26) return letters[idx];
  return `${letters[Math.floor(idx / 26) - 1]}${letters[idx % 26]}`;
}

export function findNearestVertex(pt, candidatePolys, threshold = 14) {
  let best = null;
  let bestD = threshold;
  for (const poly of candidatePolys) {
    for (const v of poly) {
      const d = dist(pt, v);
      if (d < bestD) {
        bestD = d;
        best = { x: v.x, y: v.y };
      }
    }
  }
  return best;
}

// Convert PDF points / canvas pixels to feet using standard 96 DPI and survey scale 1:N
// 1 inch = 96 CSS px -> 1 cm = 96 / 2.54 = 37.7952756 px
export const PX_PER_CM = 96 / 2.54;
export const CM_PER_FT = 30.48;

export function feetPerPixelFromScale(scaleDenom) {
  const denom = Math.max(1, Number(scaleDenom) || 3960);
  const cmRealPerPx = denom / PX_PER_CM;
  return cmRealPerPx / CM_PER_FT;
}

export function feetPerCmFromScale(scaleDenom) {
  return Math.max(1, Number(scaleDenom) || 3960) / CM_PER_FT;
}

// Convert Devanagari numerals (०-९) to ASCII digits (0-9)
export function normalizeDigits(str) {
  const map = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
  return String(str || '').replace(/[०-९]/g, (ch) => map[ch] || ch);
}

export function isPlotLabel(str) {
  return /^[0-9०-९]{1,5}[A-Za-z/]?$/.test(String(str ?? '').trim());
}

// Increment the trailing ASCII or Devanagari integer in a label while preserving script & zero-padding
export function incrementLabelText(str) {
  const s = String(str || '');
  const devaMap = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  const m = s.match(/([0-9०-९]+)(?!.*[0-9०-९])/);
  if (!m) return s;
  const raw = m[1];
  const isDeva = /[०-९]/.test(raw);
  const num = parseInt(normalizeDigits(raw), 10);
  if (!Number.isFinite(num)) return s;
  const nextStr = String(num + 1).padStart(raw.length, '0');
  const rendered = isDeva ? nextStr.replace(/\d/g, (d) => devaMap[Number(d)]) : nextStr;
  return s.slice(0, m.index) + rendered + s.slice(m.index + raw.length);
}

// Signed polygon area (positive for CW in screen coords y-down)
function signedArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

// Ensure clockwise orientation in screen coordinates (positive signed area)
export function ensureCW(pts) {
  if (!pts || pts.length < 3) return pts ? [...pts] : [];
  return signedArea(pts) < 0 ? [...pts].reverse() : [...pts];
}

function triangulatePolygon(pts) {
  const points = (pts || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (points.length < 3) return [];
  const vertices = ensureCW(points);
  const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const inTriangle = (p, a, b, c) =>
    cross(a, b, p) >= -1e-8 && cross(b, c, p) >= -1e-8 && cross(c, a, p) >= -1e-8;
  const remaining = vertices.map((_, i) => i);
  const triangles = [];
  let guard = vertices.length * vertices.length;
  while (remaining.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < remaining.length; i++) {
      const prev = remaining[(i + remaining.length - 1) % remaining.length];
      const curr = remaining[i];
      const next = remaining[(i + 1) % remaining.length];
      const a = vertices[prev], b = vertices[curr], c = vertices[next];
      if (cross(a, b, c) <= 1e-8) continue;
      if (remaining.some((idx) => idx !== prev && idx !== curr && idx !== next && inTriangle(vertices[idx], a, b, c))) continue;
      triangles.push([a, b, c]);
      remaining.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) return [];
  }
  if (remaining.length === 3) triangles.push(remaining.map((i) => vertices[i]));
  return triangles;
}

function intersectConvexPolygons(polyA, polyB) {
  let output = ensureCW(polyA);
  const clip = ensureCW(polyB);
  for (let i = 0; i < clip.length && output.length; i++) {
    output = clipPolygonByLine(output, clip[i], clip[(i + 1) % clip.length], true);
  }
  return output.length >= 3 && polygonAreaPx(output) > 1e-8 ? output : [];
}

// Returns disjoint convex pieces, preserving disconnected overlaps of concave polygons.
export function intersectPolygonComponents(polyA, polyB) {
  if (!polyA || polyA.length < 3 || !polyB || polyB.length < 3) return [];
  const aTriangles = triangulatePolygon(polyA);
  const bTriangles = triangulatePolygon(polyB);
  if (!aTriangles.length || !bTriangles.length) return [];
  const components = [];
  for (const a of aTriangles) {
    for (const b of bTriangles) {
      const piece = intersectConvexPolygons(a, b);
      if (piece.length) components.push(piece);
    }
  }
  return components;
}

// Compatibility helper for callers that need one polygon; use components to retain all pieces.
export function intersectPolygons(polyA, polyB) {
  return intersectPolygonComponents(polyA, polyB)
    .reduce((largest, piece) => polygonAreaPx(piece) > polygonAreaPx(largest) ? piece : largest, []);
}

// Convex hull (Monotonic Chain) used for merging selected plots into a single clean parcel
export function mergePolygonsHull(polygons) {
  const pts = polygons.flat().filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (pts.length < 3) return pts;
  const sorted = [...pts].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

// Interior angles (degrees) at each vertex of a polygon
export function cornerAnglesDeg(pts) {
  if (!pts || pts.length < 3) return [];
  const n = pts.length;
  return pts.map((curr, i) => {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const v1x = prev.x - curr.x, v1y = prev.y - curr.y;
    const v2x = next.x - curr.x, v2y = next.y - curr.y;
    const m1 = Math.hypot(v1x, v1y);
    const m2 = Math.hypot(v2x, v2y);
    if (m1 < 1e-6 || m2 < 1e-6) return 0;
    const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
    return (Math.acos(cos) * 180) / Math.PI;
  });
}

// Fan triangulation area cross-check from vertex anchorIdx
export function triangulationAreaPx(pts, anchorIdx = 0) {
  if (!pts || pts.length < 3) return 0;
  const o = pts[anchorIdx % pts.length];
  let sum = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[(anchorIdx + i) % pts.length];
    const b = pts[(anchorIdx + i + 1) % pts.length];
    sum += (a.x - o.x) * (b.y - o.y) - (b.x - o.x) * (a.y - o.y);
  }
  return Math.abs(sum) / 2;
}

// Divide a polygon into N roughly equal-area pieces (up to 50 per Developer Handover)
export function splitPolygonIntoN(pts, n = 2, axis = 'auto') {
  const parts = Math.max(2, Math.min(50, Math.round(n)));
  return splitPolygonByWeights(pts, Array(parts).fill(1), axis);
}

// Divide a polygon into weighted shareholder shares (e.g. [1, 1, 2] or target areas) along chosen axis
export function splitPolygonByWeights(pts, weights = [1, 1], axis = 'auto') {
  const clean = (weights || []).map((w) => Number(w)).filter((w) => Number.isFinite(w) && w > 0).slice(0, 50);
  if (clean.length < 2) return [pts];
  const result = [];
  let rem = pts;
  let remWeight = clean.reduce((s, w) => s + w, 0);
  for (let i = 0; i < clean.length - 1; i++) {
    const ratio = clean[i] / remWeight;
    const sp = splitPolygonByRatio(rem, ratio, axis);
    if (!sp) break;
    result.push(sp[0]);
    rem = sp[1];
    remWeight -= clean[i];
  }
  if (rem && rem.length >= 3) result.push(rem);
  return result;
}

// Find nearest edge midpoint across candidate polygons within threshold
export function findNearestMidpoint(pt, candidatePolys, threshold = 10) {
  let best = null;
  let bestD = threshold;
  for (const poly of candidatePolys) {
    if (!poly || poly.length < 2) continue;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const d = dist(pt, mid);
      if (d < bestD) {
        bestD = d;
        best = mid;
      }
    }
  }
  return best;
}

// Find nearest point on polygon edge, optionally offset inward/outward relative to CW orientation
export function findNearestEdgeSnap(pt, candidatePolys, threshold = 10, mode = 'center', offsetPx = 1.5) {
  let best = null;
  let bestD = threshold;
  for (const rawPoly of candidatePolys) {
    if (!rawPoly || rawPoly.length < 2) continue;
    const poly = rawPoly.length >= 3 ? ensureCW(rawPoly) : rawPoly;
    const segCount = poly.length >= 3 ? poly.length : poly.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-8) continue;
      const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
      const px = a.x + t * dx;
      const py = a.y + t * dy;
      const d = Math.hypot(pt.x - px, pt.y - py);
      if (d < bestD) {
        bestD = d;
        if (mode === 'inside' || mode === 'outside') {
          const len = Math.sqrt(lenSq);
          // For CW polygon in screen coords (y-down), inward normal is (-dy/len, dx/len)
          const sign = mode === 'inside' ? 1 : -1;
          best = { x: px + (sign * -dy * offsetPx) / len, y: py + (sign * dx * offsetPx) / len };
        } else {
          best = { x: px, y: py };
        }
      }
    }
  }
  return best;
}

// Constrain point relative to anchor using Ortho (90°) or Polar (30°/45°) angle increments
export function applyAngleConstraint(pt, anchor, stepDeg = 90) {
  if (!pt || !anchor || !stepDeg) return pt;
  const dx = pt.x - anchor.x;
  const dy = pt.y - anchor.y;
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) return pt;
  const stepRad = (stepDeg * Math.PI) / 180;
  const snappedAngle = Math.round(Math.atan2(dy, dx) / stepRad) * stepRad;
  return {
    x: anchor.x + r * Math.cos(snappedAngle),
    y: anchor.y + r * Math.sin(snappedAngle),
  };
}

// Find nearest edge midpoint handle on a polygon for click-to-insert vertex editing
export function findNearestMidpointHandle(pt, pts, threshold = 10) {
  if (!pt || !pts || pts.length < 3) return null;
  let best = null;
  let bestD = threshold;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const d = dist(pt, mid);
    if (d <= bestD) {
      bestD = d;
      best = { edgeIdx: i, pt: mid };
    }
  }
  return best;
}

// Return a new polygon array with a vertex inserted cleanly after edgeIdx
export function insertPolygonVertexAt(pts, edgeIdx, pt) {
  if (!pts || !pts.length) return [];
  const idx = Math.max(0, Math.min(pts.length - 1, edgeIdx));
  const out = pts.map((p) => ({ x: p.x, y: p.y }));
  out.splice(idx + 1, 0, { x: pt.x, y: pt.y });
  return out;
}

// Find matching vertices on other unlocked plots that share a corner with sourcePlotId[vertexIdx]
export function findSharedVertexMatches(plots, sourcePlotId, vertexIdx, tolerance = 2) {
  const src = (plots || []).find((p) => p.id === sourcePlotId);
  if (!src || !src.pts || src.pts[vertexIdx] == null) return [];
  const target = src.pts[vertexIdx];
  const matches = [];
  for (const p of plots) {
    if (p.id === sourcePlotId || p.locked || !p.pts) continue;
    for (let i = 0; i < p.pts.length; i++) {
      if (dist(p.pts[i], target) <= tolerance) {
        matches.push({ plotId: p.id, vertexIdx: i });
      }
    }
  }
  return matches;
}

// Locate raw detected PDF text labels matching a plot query (supporting Devanagari, leading zeros, and sheet offsets)
export function findOriginalSheetLabels(sheets, rawQuery, fallbackPlots = []) {
  const norm = (s) => normalizeDigits(String(s ?? '')).trim().toLowerCase().replace(/^0+(?=\d)/, '');
  const q = norm(rawQuery);
  if (!q) return [];
  const hits = [];
  for (const sh of sheets || []) {
    const sx = sh.offsetX || 0;
    const sy = sh.offsetY || 0;
    for (const d of sh.detectedLabels || []) {
      const dn = norm(d.label);
      if (dn === q || dn.startsWith(`${q}/`) || dn.startsWith(`${q}-`)) {
        hits.push({
          label: String(d.label),
          x: d.x + sx,
          y: d.y + sy,
          sheetName: sh.name || 'Sheet',
          source: 'pdf-text',
        });
      }
    }
  }
  if (hits.length) return hits;
  // Fallback: locate matching original vector plot centroid on immutable source layer
  for (const vp of fallbackPlots || []) {
    const vn = norm(vp.name);
    if (!vp.pts || !vp.pts.length) continue;
    if (vn === q || vn.startsWith(`${q}/`) || vn.startsWith(`${q}-`)) {
      const c = polygonCentroid(vp.pts);
      hits.push({
        label: String(vp.name),
        x: c.x,
        y: c.y,
        sheetName: vp.layerName || 'Source layer',
        source: 'vector-layer',
      });
    }
  }
  return hits;
}

