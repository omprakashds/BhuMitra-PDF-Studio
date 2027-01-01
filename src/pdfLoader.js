// Client-side PDF, OCG vector layer extractor, image, and blank sheet loader using pdfjs-dist

import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { isPlotLabel } from './geometry.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const DEFAULT_LAYER_PALETTE = ['#dc2626', '#0070ff', '#059669', '#7c3aed', '#d97706', '#0d9488'];

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

function parseStrokeColorArg(args, fn) {
  if (!args) return null;
  if (fn === pdfjsLib.OPS.setStrokeRGBColor) {
    if (typeof args[0] === 'string' && args[0].startsWith('#')) return args[0];
    if (args.length >= 3) {
      const mx = Math.max(args[0], args[1], args[2]);
      return mx <= 1 ? rgbToHex(args[0] * 255, args[1] * 255, args[2] * 255) : rgbToHex(args[0], args[1], args[2]);
    }
  }
  return null;
}

function pointInPolyFast(pt, pts, bbox) {
  if (pt.x < bbox.minX || pt.x > bbox.maxX || pt.y < bbox.minY || pt.y > bbox.maxY) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function calcBBox(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

function parseMetadataFromText(items) {
  const meta = { mauza: '', thanaNo: '', anchal: '', circle: '', subdivision: '', district: '', sheetNo: '' };
  for (const it of items) {
    const s = (it.str || '').trim();
    if (!s) continue;
    const mMauza = s.match(/(?:RT\s*No\s*&\s*)?Mauza\s*[-:]\s*(.+)/i);
    if (mMauza) {
      const val = mMauza[1].trim();
      meta.mauza = val;
      const mThana = val.match(/^(\d+)[_\s-]+/);
      if (mThana) meta.thanaNo = mThana[1];
    }
    const mSub = s.match(/(?:Sub[\s-]?division|अनुमंडल)\s*[-:]\s*(.+)/i);
    if (mSub) meta.subdivision = mSub[1].trim();
    const mAnchal = s.match(/(?:Anchal|Circle|अंचल)\s*[-:]\s*(.+)/i);
    if (mAnchal) {
      const val = mAnchal[1].trim();
      if (!meta.anchal) meta.anchal = val;
      if (!meta.circle) meta.circle = val;
    }
    const mDist = s.match(/(?:District|जिला)\s*[-:]\s*(.+)/i);
    if (mDist) meta.district = mDist[1].trim();
    const mSheet = s.match(/(?:Sheet\s*(?:No\.?|Number)?|शीट\s*(?:सं\.?|संख्या)?)\s*[-:]\s*([A-Za-z0-9०-९/_-]+)/i);
    if (mSheet) meta.sheetNo = mSheet[1].trim();
  }
  return meta;
}

export async function loadFileAsSheet(file) {
  if (!file) throw new Error('No file selected.');
  if (file.size > 40 * 1024 * 1024) {
    throw new Error('File exceeds 40 MB limit.');
  }
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || file.type === 'application/pdf') {
    return loadPdfAsSheet(file);
  }
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext) || file.type.startsWith('image/')) {
    return loadImageAsSheet(file);
  }
  throw new Error('Unsupported file type. Please choose a PDF, JPG, or PNG file.');
}

async function loadPdfAsSheet(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const page = await pdf.getPage(1);

  const baseViewport = page.getViewport({ scale: 1 });
  const maxDim = 2200;
  const scale = Math.min(2.2, maxDim / Math.max(baseViewport.width, baseViewport.height));
  const viewport = page.getViewport({ scale });

  // Render raster fallback canvas (used cleanly for scanned PDFs without vector layers)
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;

  // Read text items & metadata
  const detectedLabels = [];
  let sheetMeta = { mauza: '', thanaNo: '', anchal: '', district: '' };
  try {
    const textContent = await page.getTextContent();
    sheetMeta = parseMetadataFromText(textContent.items);
    for (const item of textContent.items) {
      const str = (item.str || '').trim();
      if (isPlotLabel(str)) {
        const tx = item.transform[4] * scale;
        const ty = viewport.height - item.transform[5] * scale;
        detectedLabels.push({ label: str, x: tx, y: ty });
      }
    }
  } catch {
    // Optional on scanned PDFs
  }

  // Extract real OCG layers & vector plot polygons (e.g. 428_Dhawai-wtrwrr.pdf)
  const extractedLayers = [];
  try {
    const oc = await pdf.getOptionalContentConfig();
    const ops = await page.getOperatorList();
    const stack = [];
    const layerData = new Map(); // id -> { name, color, polys: [] }

    const ensureLayer = (id) => {
      if (!layerData.has(id)) {
        const g = oc && oc.getGroup ? oc.getGroup(id) : null;
        const name = g && g.name ? g.name : id;
        const idx = layerData.size;
        layerData.set(id, {
          id,
          name,
          color: DEFAULT_LAYER_PALETTE[idx % DEFAULT_LAYER_PALETTE.length],
          originalColor: DEFAULT_LAYER_PALETTE[idx % DEFAULT_LAYER_PALETTE.length],
          polys: [],
        });
      }
      return layerData.get(id);
    };

    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      if (fn === pdfjsLib.OPS.beginMarkedContentProps) {
        const id = args && args[1] && args[1].id ? args[1].id : 'base';
        stack.push(id);
        ensureLayer(id);
      } else if (fn === pdfjsLib.OPS.endMarkedContent) {
        stack.pop();
      } else if (fn === pdfjsLib.OPS.setStrokeRGBColor) {
        const lid = stack[stack.length - 1];
        if (lid && layerData.has(lid)) {
          const hex = parseStrokeColorArg(args, fn);
          if (hex) {
            layerData.get(lid).color = hex;
            layerData.get(lid).originalColor = hex;
          }
        }
      } else if (fn === pdfjsLib.OPS.constructPath) {
        const lid = stack[stack.length - 1] || 'base';
        const subOps = (args && args[0]) || [];
        const coords = (args && args[1]) || [];
        let ci = 0;
        const pts = [];
        for (const sop of subOps) {
          if (sop === 13 || sop === 14) {
            pts.push({ x: coords[ci] * scale, y: viewport.height - coords[ci + 1] * scale });
            ci += 2;
          } else if (sop === 15) {
            // Cubic bezier curve: capture endpoint (cp1, cp2, end) so the
            // polygon path isn't broken. Straight-line approximation.
            if (ci + 5 < coords.length) {
              pts.push({ x: coords[ci + 4] * scale, y: viewport.height - coords[ci + 5] * scale });
            }
            ci += 6;
          } else if (sop === 16 || sop === 17) {
            // Quadratic bezier curve: capture endpoint (cp, end).
            if (ci + 3 < coords.length) {
              pts.push({ x: coords[ci + 2] * scale, y: viewport.height - coords[ci + 3] * scale });
            }
            ci += 4;
          }
        }
        if (pts.length >= 3) {
          const bbox = calcBBox(pts);
          // Skip full-page outer clip/frame boxes & degenerate slivers
          if (bbox.w < viewport.width * 0.9 && bbox.h < viewport.height * 0.9 && bbox.w > 2 && bbox.h > 2) {
            ensureLayer(lid).polys.push({ pts, bbox });
          }
        }
      }
    }

    // Extract text strings + positions per OCG layer (so 'CS_Merge - Default' pairs strictly with 'CS_Merge')
    const layerTextLabels = new Map(); // ocgId -> [{ label, x, y }]
    let curText = '';
    let curPos = null;
    const textStack = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      if (fn === pdfjsLib.OPS.beginMarkedContentProps) {
        textStack.push(args && args[1] && args[1].id ? args[1].id : 'base');
      } else if (fn === pdfjsLib.OPS.endMarkedContent) {
        textStack.pop();
      } else if (fn === pdfjsLib.OPS.beginText) {
        curText = '';
        curPos = null;
      } else if (fn === pdfjsLib.OPS.setTextMatrix && args) {
        curPos = { x: args[4] * scale, y: viewport.height - args[5] * scale };
      } else if (fn === pdfjsLib.OPS.showText && args) {
        const glyphs = args[0] || [];
        for (const g of glyphs) {
          if (g && typeof g === 'object' && g.unicode) curText += g.unicode;
        }
      } else if (fn === pdfjsLib.OPS.endText && curPos) {
        const clean = curText.trim();
        if (isPlotLabel(clean)) {
          const lid = textStack[textStack.length - 1] || 'base';
          if (!layerTextLabels.has(lid)) layerTextLabels.set(lid, []);
          layerTextLabels.get(lid).push({ label: clean, x: curPos.x, y: curPos.y });
        }
      }
    }

    // Build lookup from base layer name -> companion label list (e.g. "CS_Merge" <- "CS_Merge - Default")
    const labelsByBaseName = new Map();
    for (const [lid, list] of layerTextLabels.entries()) {
      const g = oc && oc.getGroup ? oc.getGroup(lid) : null;
      const gName = (g && g.name ? g.name : lid).replace(/\s*-\s*Default$/i, '').trim().toLowerCase();
      if (!labelsByBaseName.has(gName)) labelsByBaseName.set(gName, []);
      labelsByBaseName.get(gName).push(...list);
    }

    // Helper for polygon area & centroid (used for nested hit-testing and fast label drawing)
    const polyMetrics = (pts) => {
      let a2 = 0, cx = 0, cy = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const cross = pts[j].x * pts[i].y - pts[i].x * pts[j].y;
        a2 += cross;
        cx += (pts[j].x + pts[i].x) * cross;
        cy += (pts[j].y + pts[i].y) * cross;
      }
      const area = Math.abs(a2) / 2;
      if (Math.abs(a2) > 1e-6) {
        return { area, cx: cx / (3 * a2), cy: cy / (3 * a2) };
      }
      const sx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const sy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      return { area, cx: sx, cy: sy };
    };

    // Match text labels inside each polygon using 2-pass assignment:
    // Pass 1: strict point-in-polygon preferring smallest enclosing polygon (unused labels first)
    // Pass 2: nearest unused label within a tight tolerance for narrow sliver polygons
    for (const ld of layerData.values()) {
      if (ld.polys.length === 0) continue;
      const baseKey = ld.name.replace(/\s*-\s*Default$/i, '').trim().toLowerCase();
      const scopedLabels = labelsByBaseName.get(baseKey);
      const candidates = scopedLabels && scopedLabels.length ? scopedLabels : detectedLabels;
      const usedLbl = new Set();

      const enriched = ld.polys.map((poly, idx) => {
        const m = polyMetrics(poly.pts);
        return { idx, pts: poly.pts, bbox: poly.bbox, area: m.area, cx: m.cx, cy: m.cy, name: '' };
      });

      // Pass 1: strict interior match (smallest polygon claims the label first)
      const orderByArea = [...enriched].sort((a, b) => a.area - b.area);
      for (const ep of orderByArea) {
        for (let li = 0; li < candidates.length; li++) {
          if (usedLbl.has(li)) continue;
          const lbl = candidates[li];
          if (pointInPolyFast(lbl, ep.pts, ep.bbox)) {
            ep.name = lbl.label;
            usedLbl.add(li);
            break;
          }
        }
      }

      // Pass 2: fallback nearest unused label for sliver/offset-baseline polygons
      for (const ep of orderByArea) {
        if (ep.name) continue;
        const maxDist = Math.max(24, Math.hypot(ep.bbox.w, ep.bbox.h) * 0.85);
        let bestLi = -1;
        let bestD = maxDist;
        for (let li = 0; li < candidates.length; li++) {
          if (usedLbl.has(li)) continue;
          const lbl = candidates[li];
          if (
            lbl.x < ep.bbox.minX - maxDist ||
            lbl.x > ep.bbox.maxX + maxDist ||
            lbl.y < ep.bbox.minY - maxDist ||
            lbl.y > ep.bbox.maxY + maxDist
          ) {
            continue;
          }
          const d = Math.hypot(lbl.x - ep.cx, lbl.y - ep.cy);
          if (d < bestD) {
            bestD = d;
            bestLi = li;
          }
        }
        if (bestLi !== -1) {
          ep.name = candidates[bestLi].label;
          usedLbl.add(bestLi);
        }
      }

      const plots = enriched.map((ep) => ({
        name: ep.name || `${ld.id}-${ep.idx + 1}`,
        pts: ep.pts,
        bbox: ep.bbox,
        areaPx: ep.area,
        cx: ep.cx,
        cy: ep.cy,
        unlabeled: !ep.name,
      }));
      extractedLayers.push({
        id: ld.id,
        name: ld.name,
        color: ld.color,
        originalColor: ld.originalColor,
        visible: true,
        locked: false,
        print: true,
        opacity: 1,
        lineMm: null,
        useInkOverride: false,
        offsetX: 0,
        offsetY: 0,
        plots,
        isVectorExtracted: true,
      });
    }
  } catch {
    // Fall back gracefully to raster canvas for non-vector PDFs
  }

  const hasVectorLayers = extractedLayers.length > 0;
  const metaParts = [];
  if (sheetMeta.mauza) metaParts.push(`Mauza: ${sheetMeta.mauza}`);
  if (sheetMeta.anchal) metaParts.push(`Anchal: ${sheetMeta.anchal}`);
  if (sheetMeta.district) metaParts.push(`District: ${sheetMeta.district}`);

  return {
    id: `sheet-${Date.now()}`,
    name: file.name,
    kind: hasVectorLayers ? 'vector-pdf' : 'canvas',
    canvas,
    dataUrl: hasVectorLayers ? undefined : canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
    pdfWidthPt: baseViewport.width,
    pdfHeightPt: baseViewport.height,
    scaleFactor: scale,
    pageCount: pdf.numPages,
    sheetMeta,
    metaNote: metaParts.join(' · '),
    detectedLabels,
    offsetX: 0,
    offsetY: 0,
    lineColor: '#000000',
    lineWidth: 1.2,
    fadeText: 'off',
    mapOnly: false,
    visible: true,
    layers: extractedLayers,
    customTexts: [],
  };
}

function loadImageAsSheet(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve({
          id: `sheet-${Date.now()}`,
          name: file.name,
          kind: 'image',
          canvas,
          dataUrl: reader.result,
          width: img.naturalWidth,
          height: img.naturalHeight,
          detectedLabels: [],
          sheetMeta: { mauza: '', thanaNo: '', anchal: '', district: '' },
          offsetX: 0,
          offsetY: 0,
          lineColor: '#000000',
          lineWidth: 1.6,
          fadeText: 'off',
          mapOnly: false,
          visible: true,
          layers: [],
          customTexts: [],
        });
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function createBlankSheet(width = 960, height = 1280) {
  return {
    id: `sheet-blank-${Date.now()}`,
    name: 'Blank sheet',
    kind: 'blank',
    width,
    height,
    offsetX: 0,
    offsetY: 0,
    lineColor: '#000000',
    lineWidth: 1.6,
    fadeText: 'off',
    mapOnly: false,
    visible: true,
    layers: [],
    customTexts: [],
    sheetMeta: { mauza: '', thanaNo: '', anchal: '', district: '' },
  };
}
