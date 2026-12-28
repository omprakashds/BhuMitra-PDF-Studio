// Exports: Vector PDF (pdf-lib) with Print Studio options, PNG cards, Excel (.xlsx/.csv), Word (.doc), Printable reports

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as XLSX from 'xlsx';
import {
  polygonAreaPx,
  polygonPerimeterPx,
  polygonCentroid,
  triangulationAreaPx,
  feetPerPixelFromScale,
  dist,
} from './geometry.js';
import {
  formatArea,
  formatLength,
  sqFtToArea,
  formatAreaNumber,
  formatCompoundBKD,
  areaUnitLabel,
} from './units.js';
import { plotColors, usesClassificationColor } from './classification.js';

const LAND_CLASS_LABELS = {
  government: 'Government',
  raiyati: 'Raiyati',
  bandobasti: 'Bandobasti',
};
const FEATURE_CLASS_LABELS = {
  canal: 'Canal',
  road: 'Road',
  building: 'Building',
  water: 'Water',
  other: 'Other',
};
const landClassLabel = (plot) => LAND_CLASS_LABELS[plot.landClass] || '';
const featureClassLabel = (plot) => FEATURE_CLASS_LABELS[plot.featureClass] || '';

const PAPER_SIZES_PT = {
  A0: [2383.94, 3370.39],
  A1: [1683.78, 2383.94],
  A2: [1190.55, 1683.78],
  A3: [841.89, 1190.55],
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
};

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function hexToRgb01(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#008469');
  if (!m) return rgb(0, 0.52, 0.41);
  return rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Vector PDF Print & Export Studio
export async function exportVectorPdf(state, opts = {}) {
  const {
    content = 'all_plots', // all | all_plots | plots_only | layers | color:#hex
    selectedLayerIds = null,
    paper = 'original',
    orientation = 'auto',
    marginMm = 0,
    blackOnly = false,
    useOriginalStyles = true,
    includeMeasurements = false,
    previewOnly = false,
  } = opts;

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const primarySheet = state.sheets[0];
  const sheetW = primarySheet?.width || 920;
  const sheetH = primarySheet?.height || 1220;
  const ptScale = 72 / 96;
  const srcW = primarySheet?.pdfWidthPt || Math.max(400, sheetW * ptScale);
  const srcH = primarySheet?.pdfHeightPt || Math.max(400, sheetH * ptScale);

  let pageW = srcW;
  let pageH = srcH;
  if (paper !== 'original' && PAPER_SIZES_PT[paper]) {
    const [pw, ph] = PAPER_SIZES_PT[paper];
    if (orientation === 'landscape') { pageW = Math.max(pw, ph); pageH = Math.min(pw, ph); }
    else if (orientation === 'portrait') { pageW = Math.min(pw, ph); pageH = Math.max(pw, ph); }
    else { pageW = srcW > srcH ? Math.max(pw, ph) : Math.min(pw, ph); pageH = srcW > srcH ? Math.min(pw, ph) : Math.max(pw, ph); }
  }

  const marginPt = Math.max(0, Number(marginMm) || 0) * (72 / 25.4);
  const fitScale =
    paper === 'original'
      ? 1
      : Math.min((pageW - marginPt * 2) / (sheetW * ptScale), (pageH - marginPt * 2) / (sheetH * ptScale));
  const effScale = ptScale * fitScale;
  const oxBase = (pageW - sheetW * effScale) / 2;
  const oyBase = (pageH - sheetH * effScale) / 2;

  const page = pdfDoc.addPage([pageW, pageH]);
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });

  const includeSourceLayers = content !== 'plots_only';
  const includePlots = content !== 'all' && !content.startsWith('color:');

  if (includeSourceLayers) {
    for (const sheet of state.sheets) {
      if (!sheet.visible) continue;
      if (sheet.canvas && (sheet.kind === 'canvas' || sheet.kind === 'image')) {
        try {
          const pngBytes = await fetch(sheet.canvas.toDataURL('image/png')).then((r) => r.arrayBuffer());
          const embedded = await pdfDoc.embedPng(pngBytes);
          page.drawImage(embedded, {
            x: oxBase + (sheet.offsetX || 0) * effScale,
            y: pageH - oyBase - ((sheet.offsetY || 0) + sheet.height) * effScale,
            width: sheet.width * effScale,
            height: sheet.height * effScale,
          });
        } catch {
          // ignore
        }
      }

      for (const layer of sheet.layers || []) {
        if (layer.print === false && content !== 'layers') continue;
        if (!layer.visible && content !== 'layers') continue;
        if (content === 'layers' && selectedLayerIds && !selectedLayerIds.includes(layer.id)) continue;
        if (content.startsWith('color:')) {
          const want = content.slice(6).toLowerCase();
          if ((layer.color || '').toLowerCase() !== want) continue;
        }
        const stroke = blackOnly
          ? rgb(0, 0, 0)
          : hexToRgb01(useOriginalStyles ? layer.originalColor || layer.color : layer.color || sheet.lineColor || '#000000');
        const ox = (sheet.offsetX || 0) + (layer.offsetX || 0);
        const oy = (sheet.offsetY || 0) + (layer.offsetY || 0);
        const lw = layer.lineMm ? layer.lineMm * (72 / 25.4) : Math.max(0.35, (sheet.lineWidth || 1.2) * 0.55);

        for (const lp of layer.plots || []) {
          const pts = lp.pts;
          if (!pts || pts.length < 3) continue;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            page.drawLine({
              start: { x: oxBase + (a.x + ox) * effScale, y: pageH - oyBase - (a.y + oy) * effScale },
              end: { x: oxBase + (b.x + ox) * effScale, y: pageH - oyBase - (b.y + oy) * effScale },
              thickness: lw,
              color: stroke,
              opacity: layer.opacity ?? 1,
            });
          }
          if (!lp.unlabeled && (layer.plots.length <= 250 || !sheet.mapOnly)) {
            const c = polygonCentroid(pts);
            page.drawText(String(lp.name), {
              x: oxBase + (c.x + ox) * effScale - 4,
              y: pageH - oyBase - (c.y + oy) * effScale - 2,
              size: layer.plots.length > 400 ? 4.5 : 8,
              font: fontBold,
              color: stroke,
            });
          }
        }
      }

      // Draw custom text annotations added in Edit PDF
      for (const tx of sheet.customTexts || []) {
        page.drawText(String(tx.text), {
          x: oxBase + tx.x * effScale,
          y: pageH - oyBase - tx.y * effScale,
          size: Math.max(6, (tx.size || 10) * fitScale),
          font: tx.bold ? fontBold : font,
          color: blackOnly ? rgb(0, 0, 0) : hexToRgb01(tx.color || '#d11b24'),
        });
      }
    }
  }

  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  if (includePlots) {
    for (const p of state.plots) {
      const pts = p.pts;
      if (!pts || pts.length < 3) continue;
      const stroke = blackOnly ? rgb(0, 0, 0) : hexToRgb01(plotColors(p, '#007a63', state.classificationToolsEnabled).stroke);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        page.drawLine({
          start: { x: oxBase + a.x * effScale, y: pageH - oyBase - a.y * effScale },
          end: { x: oxBase + b.x * effScale, y: pageH - oyBase - b.y * effScale },
          thickness: 1.5,
          color: stroke,
        });
        if (includeMeasurements) {
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const lenStr = formatLength(dist(a, b) * ftPerPx, state.units.lengthUnit, state.units, 'en');
          page.drawText(lenStr, {
            x: oxBase + mid.x * effScale - 10,
            y: pageH - oyBase - mid.y * effScale + 2,
            size: 6,
            font,
            color: rgb(0.15, 0.15, 0.25),
          });
        }
      }
      const c = polygonCentroid(pts);
      const sqft = polygonAreaPx(pts) * ftPerPx * ftPerPx;
      page.drawText(String(p.name), {
        x: oxBase + c.x * effScale - 6,
        y: pageH - oyBase - c.y * effScale + 2,
        size: 9,
        font: fontBold,
        color: blackOnly ? rgb(0, 0, 0) : rgb(0.13, 0.14, 0.27),
      });
      page.drawText(`${formatAreaNumber(sqFtToArea(sqft, state.units.areaUnit, state.units), state.units.areaUnit)} ${state.units.areaUnit}`, {
        x: oxBase + c.x * effScale - 12,
        y: pageH - oyBase - c.y * effScale - 8,
        size: 7,
        font,
        color: stroke,
      });
    }
  }

  // Footer strip
  page.drawRectangle({
    x: 16,
    y: 12,
    width: Math.min(pageW - 32, 620),
    height: 22,
    color: rgb(0.95, 0.96, 0.98),
    borderColor: rgb(0.86, 0.89, 0.93),
    borderWidth: 0.6,
  });
  page.drawText(
    `BhuMitra PDF Studio  |  ${state.projectName || 'Survey Map'}  |  Scale 1:${state.scaleDenom}  |  Plots: ${state.plots.length}`,
    { x: 24, y: 19, size: 8, font: fontBold, color: rgb(0.15, 0.15, 0.36) },
  );

  // Page 2: Plot register table
  if (includePlots && state.plots.length > 0) {
    const rPage = pdfDoc.addPage([595, 842]);
    rPage.drawText('BhuMitra PDF Studio — Plot Area Register', { x: 40, y: 800, size: 16, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    rPage.drawText(`Project: ${state.projectName || 'Untitled'}   Scale: 1:${state.scaleDenom}   Unit: ${state.units.areaUnit}`, { x: 40, y: 780, size: 10, font, color: rgb(0.38, 0.41, 0.5) });
    let y = 748;
    for (const [label, x] of [['Plot', 40], ['Layer', 105], ['Decimal', 175], ['Katha', 245], ['Sq Ft', 315], ['Sq M', 385], ['B·K·D', 455]]) {
      rPage.drawText(label, { x, y, size: 9, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    }
    rPage.drawLine({ start: { x: 40, y: y - 5 }, end: { x: 555, y: y - 5 }, thickness: 0.8, color: rgb(0.82, 0.85, 0.9) });
    y -= 20;
    let totalSqFt = 0;
    for (const p of state.plots) {
      if (y < 60) break;
      const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
      totalSqFt += sqft;
      rPage.drawText(String(p.name), { x: 40, y, size: 9, font: fontBold, color: rgb(0.13, 0.14, 0.27) });
      rPage.drawText(String(p.layer || '—').slice(0, 10), { x: 105, y, size: 8.5, font });
      rPage.drawText(formatAreaNumber(sqFtToArea(sqft, 'decimal', state.units), 'decimal'), { x: 175, y, size: 9, font });
      rPage.drawText(formatAreaNumber(sqFtToArea(sqft, 'katha', state.units), 'katha'), { x: 245, y, size: 9, font });
      rPage.drawText(formatAreaNumber(sqft, 'sqft'), { x: 315, y, size: 9, font });
      rPage.drawText(formatAreaNumber(sqFtToArea(sqft, 'sqm', state.units), 'sqm'), { x: 385, y, size: 9, font });
      rPage.drawText(formatCompoundBKD(sqft, state.units).bkd, { x: 455, y, size: 9, font });
      y -= 17;
    }
    rPage.drawText(`Total (${state.plots.length} plots): ${formatAreaNumber(sqFtToArea(totalSqFt, 'decimal', state.units), 'decimal')} decimal / ${formatAreaNumber(totalSqFt, 'sqft')} sq ft`, { x: 40, y: y - 12, size: 10, font: fontBold, color: rgb(0, 0.48, 0.39) });
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  if (previewOnly) {
    window.open(URL.createObjectURL(blob), '_blank');
  } else {
    const safeName = (state.projectName || 'bhumitra-map').replace(/[^a-z0-9-_]+/gi, '-');
    triggerDownload(blob, `${safeName}-vector.pdf`);
  }
}

export function exportMapPng(canvas, projectName = 'bhumitra-map') {
  canvas.toBlob((blob) => {
    if (!blob) return;
    triggerDownload(blob, `${projectName.replace(/[^a-z0-9-_]+/gi, '-')}-view.png`);
  }, 'image/png');
}

export function exportPlotCardPng(plot, state) {
  if (!plot) return;
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const sqft = polygonAreaPx(plot.pts) * ftPerPx * ftPerPx;
  const perimFt = polygonPerimeterPx(plot.pts) * ftPerPx;

  const w = 640, h = 420;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1f4fa'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#27265c'; ctx.fillRect(0, 0, w, 58);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText(`BhuMitra PDF Studio · Plot ${plot.name}`, 24, 37);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#dce2ee'; ctx.lineWidth = 1.5;
  ctx.fillRect(24, 78, w - 48, h - 102); ctx.strokeRect(24, 78, w - 48, h - 102);

  const xs = plot.pts.map((p) => p.x); const ys = plot.pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
  const scale = Math.min(220 / bw, 220 / bh);
  const ox = 54 + (220 - bw * scale) / 2, oy = 112 + (220 - bh * scale) / 2;

  ctx.beginPath();
  plot.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(ox + (p.x - minX) * scale, oy + (p.y - minY) * scale) : ctx.lineTo(ox + (p.x - minX) * scale, oy + (p.y - minY) * scale)));
  ctx.closePath();
  const colors = plotColors(plot, '#007a63', state.classificationToolsEnabled);
  ctx.fillStyle = `${colors.fill}24`; ctx.fill();
  ctx.strokeStyle = colors.stroke; ctx.lineWidth = 2.5; ctx.stroke();

  const rx = 315;
  ctx.fillStyle = '#606880'; ctx.font = 'bold 12px Inter, Arial, sans-serif';
  ctx.fillText('PLOT AREA SUMMARY', rx, 118);
  const bkd = formatCompoundBKD(sqft, state.units);
  let ry = 146;
  for (const [k, v] of [
    ['Decimal', formatArea(sqft, 'decimal', state.units, state.lang)],
    ['Katha', formatArea(sqft, 'katha', state.units, state.lang)],
    ['Dhur', formatArea(sqft, 'dhur', state.units, state.lang)],
    ['B·K·D', bkd.bkd],
    ['Sq Ft', formatArea(sqft, 'sqft', state.units, state.lang)],
    ['Sq M', formatArea(sqft, 'sqm', state.units, state.lang)],
    ['Perimeter', formatLength(perimFt, state.units.lengthUnit, state.units, state.lang)],
    ['Scale', `1:${state.scaleDenom}`],
    ['Land class', landClassLabel(plot) || '—'],
    ['Map feature', featureClassLabel(plot) || '—'],
  ]) {
    ctx.fillStyle = '#606880'; ctx.font = '12px Inter, Arial, sans-serif'; ctx.fillText(k, rx, ry);
    ctx.fillStyle = '#212445'; ctx.font = 'bold 12px Inter, Arial, sans-serif'; ctx.fillText(v, rx + 96, ry);
    ry += 24;
  }
  c.toBlob((blob) => { if (blob) triggerDownload(blob, `plot-${String(plot.name).replace(/[^a-z0-9-_]+/gi, '-')}-card.png`); }, 'image/png');
}

export function exportXlsxRegister(state) {
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const rows = state.plots.map((p) => {
    const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
    const perimFt = polygonPerimeterPx(p.pts) * ftPerPx;
    return {
      'Plot No.': p.name,
      Layer: p.layer || '',
      'Land Class': landClassLabel(p),
      'Land Class Source': p.landClassSource || '',
      'Map Feature': featureClassLabel(p),
      'Feature Class Source': p.featureClassSource || '',
      'Color Mode': usesClassificationColor(p, state.classificationToolsEnabled) ? 'By class' : 'Manual',
      Status: p.locked ? 'Locked' : 'Open',
      Sides: p.pts.length,
      Decimal: Number(sqFtToArea(sqft, 'decimal', state.units).toFixed(4)),
      Katha: Number(sqFtToArea(sqft, 'katha', state.units).toFixed(4)),
      Dhur: Number(sqFtToArea(sqft, 'dhur', state.units).toFixed(2)),
      Bigha: Number(sqFtToArea(sqft, 'bigha', state.units).toFixed(4)),
      Acre: Number(sqFtToArea(sqft, 'acre', state.units).toFixed(4)),
      Hectare: Number(sqFtToArea(sqft, 'hectare', state.units).toFixed(4)),
      'Sq Ft': Number(sqft.toFixed(1)),
      'Sq M': Number(sqFtToArea(sqft, 'sqm', state.units).toFixed(2)),
      'Bigha-Katha-Dhur': formatCompoundBKD(sqft, state.units).bkd,
      Perimeter: formatLength(perimFt, state.units.lengthUnit, state.units, 'en'),
      Notes: p.notes || '',
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'Plot No.': 'No plots yet' }]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Plots');
  XLSX.writeFile(wb, `${(state.projectName || 'bhumitra').replace(/[^a-z0-9-_]+/gi, '-')}-plots.xlsx`);
}

export function exportCsvExcel(state) {
  exportXlsxRegister(state);
}

export function buildLandReportHtml(state, opts = {}) {
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const {
    officeName = '',
    officeColor = '#27265c',
    mauza = state.sheets[0]?.sheetMeta?.mauza || '',
    thanaNo = state.sheets[0]?.sheetMeta?.thanaNo || '',
    anchal = state.sheets[0]?.sheetMeta?.anchal || '',
    district = state.sheets[0]?.sheetMeta?.district || '',
    sheetNo = '1',
    khataNo = '',
    date = new Date().toLocaleDateString('en-IN'),
    chauhaddi = { n: '', s: '', e: '', w: '' },
    notes = '1. Area calculated from traced PDF geometry at the stated scale.\n2. Verify field boundaries with original survey records.\n3. Prepared using BhuMitra PDF Studio.',
    signatureName = '',
    signatureRole = 'Amin / Surveyor',
    includeCalcPages = false,
    includeFooter = true,
  } = opts;

  let totalSqFt = 0;
  const rowsHtml = state.plots
    .map((p) => {
      const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
      totalSqFt += sqft;
      const bkd = formatCompoundBKD(sqft, state.units);
      return `<tr>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td>${escapeHtml(p.layer || khataNo || '—')}</td>
        <td>${escapeHtml(landClassLabel(p) || '—')}</td>
        <td>${escapeHtml(featureClassLabel(p) || '—')}</td>
        <td>${formatAreaNumber(sqFtToArea(sqft, 'decimal', state.units), 'decimal')}</td>
        <td>${bkd.kd}</td>
        <td>${sqft.toFixed(1)}</td>
        <td>${escapeHtml(p.notes || '')}</td>
      </tr>`;
    })
    .join('');

  const calcPagesHtml = includeCalcPages
    ? state.plots
        .map((p) => {
          const areaPx = polygonAreaPx(p.pts);
          const triPx = triangulationAreaPx(p.pts);
          const sqft = areaPx * ftPerPx * ftPerPx;
          const sides = p.pts
            .map((pt, i) => `P${i + 1}–P${((i + 1) % p.pts.length) + 1}: ${formatLength(dist(pt, p.pts[(i + 1) % p.pts.length]) * ftPerPx, state.units.lengthUnit, state.units, 'en')}`)
            .join(' · ');
          return `<div style="page-break-before:always;border:1px solid #dce2ee;padding:16px;border-radius:8px;margin-top:16px;">
            <h3 style="margin:0 0 6px;color:#27265c;">Calculation Sheet — Plot ${escapeHtml(p.name)}</h3>
            <p style="font-size:12px;color:#606880;">Shoelace area: ${areaPx.toFixed(1)} px² · Triangles check: ${triPx.toFixed(1)} px² · Scale: 1:${state.scaleDenom}</p>
            <p style="font-size:12.5px;"><strong>Final Area:</strong> ${formatArea(sqft, 'decimal', state.units, 'en')} · ${formatArea(sqft, 'katha', state.units, 'en')} · ${sqft.toFixed(1)} sq ft</p>
            <p style="font-size:12px;"><strong>Sides:</strong> ${escapeHtml(sides)}</p>
          </div>`;
        })
        .join('')
    : '';

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Land Measurement Report — BhuMitra PDF Studio</title>
<style>
  body { font-family: Inter, -apple-system, Segoe UI, Arial, sans-serif; color: #212445; margin: 28px; }
  .letterhead { border-bottom: 2px solid ${escapeHtml(officeColor)}; padding-bottom: 8px; margin-bottom: 14px; }
  .office { color: ${escapeHtml(officeColor)}; font-size: 20px; font-weight: 800; margin: 0; }
  h1 { color: #27265c; margin: 4px 0 6px; font-size: 18px; }
  .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 14px; font-size: 12px; margin-bottom: 14px; background: #f8fafd; padding: 10px; border: 1px solid #dce2ee; border-radius: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 14px; }
  th, td { border: 1px solid #dce2ee; padding: 7px 9px; text-align: left; }
  th { background: #f1f4fa; color: #27265c; }
  tfoot td { font-weight: 700; background: #dcf6ed; color: #00644e; }
  .notes { font-size: 11.5px; color: #475569; white-space: pre-line; margin: 12px 0; }
  .sig { display: flex; justify-content: flex-end; margin-top: 32px; text-align: center; font-size: 12px; }
  .sig-box { border-top: 1px solid #212445; padding-top: 4px; min-width: 180px; }
  .footer { margin-top: 22px; font-size: 10.5px; color: #606880; border-top: 1px solid #dce2ee; padding-top: 6px; }
  @media print { .no-print { display: none; } }
</style></head>
<body>
  <button class="no-print" onclick="window.print()" style="float:right;padding:8px 14px;background:#007a63;color:#fff;border:0;border-radius:8px;cursor:pointer;">Print / Save PDF</button>
  <div class="letterhead">
    ${officeName ? `<p class="office">${escapeHtml(officeName)}</p>` : ''}
    <h1>Land Measurement Report</h1>
  </div>
  <div class="meta-grid">
    <div><strong>Mauza:</strong> ${escapeHtml(mauza || '—')}</div>
    <div><strong>Thana no.:</strong> ${escapeHtml(thanaNo || '—')}</div>
    <div><strong>Anchal:</strong> ${escapeHtml(anchal || '—')}</div>
    <div><strong>District:</strong> ${escapeHtml(district || '—')}</div>
    <div><strong>Sheet no.:</strong> ${escapeHtml(sheetNo)}</div>
    <div><strong>Scale:</strong> 1:${state.scaleDenom}</div>
    <div><strong>Date:</strong> ${escapeHtml(date)}</div>
    <div><strong>Chauhaddi:</strong> N:${escapeHtml(chauhaddi.n || '—')} S:${escapeHtml(chauhaddi.s || '—')} E:${escapeHtml(chauhaddi.e || '—')} W:${escapeHtml(chauhaddi.w || '—')}</div>
  </div>
  <table>
    <thead><tr><th>Khesra no.</th><th>Khata / Layer</th><th>Land class · user-entered</th><th>Map feature</th><th>Area (decimal)</th><th>Katha · dhur</th><th>Sq Ft</th><th>Remarks</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="8">No worked plots yet.</td></tr>'}</tbody>
    <tfoot><tr><td>Total (${state.plots.length})</td><td colspan="7">${formatArea(totalSqFt, 'decimal', state.units, 'en')} · ${formatArea(totalSqFt, 'katha', state.units, 'en')} · ${formatArea(totalSqFt, 'sqft', state.units, 'en')}</td></tr></tfoot>
  </table>
  <div class="notes">${escapeHtml(notes)}</div>
  <div class="sig"><div class="sig-box"><strong>${escapeHtml(signatureName || ' ')}</strong><br>${escapeHtml(signatureRole)}</div></div>
  ${calcPagesHtml}
  ${includeFooter ? `<div class="footer">Generated with BhuMitra PDF Studio · Unit: ${escapeHtml(areaUnitLabel(state.units.areaUnit, 'en'))}</div>` : ''}
</body></html>`;
}

export function openPrintableReport(state, title = 'Calculation Report', opts = {}) {
  const html = buildLandReportHtml(state, { ...opts, officeName: opts.officeName || title });
  const w = window.open('', '_blank', 'width=920,height=700');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}

export function exportWordReport(state, opts = {}) {
  const html = buildLandReportHtml(state, opts);
  const blob = new Blob(['\uFEFF' + html], { type: 'application/msword' });
  const safeName = (state.projectName || 'bhumitra-report').replace(/[^a-z0-9-_]+/gi, '-');
  triggerDownload(blob, `${safeName}-report.doc`);
}
