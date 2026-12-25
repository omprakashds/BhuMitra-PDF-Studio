// Exports: Vector PDF (pdf-lib), PNG map/area card, CSV/Excel plot register, Printable report

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  polygonAreaPx,
  polygonPerimeterPx,
  polygonCentroid,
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

export async function exportVectorPdf(state) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const primarySheet = state.sheets[0];
  const sheetW = primarySheet?.width || 920;
  const sheetH = primarySheet?.height || 1220;

  // Convert 96px/in sheet to 72pt/in PDF page
  const ptScale = 72 / 96;
  const pageW = Math.max(400, sheetW * ptScale);
  const pageH = Math.max(400, sheetH * ptScale);

  const page = pdfDoc.addPage([pageW, pageH]);
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });

  // Embed raster sheets if present
  for (const sheet of state.sheets) {
    if (!sheet.visible) continue;
    if (sheet.canvas && (sheet.kind === 'canvas' || sheet.kind === 'image')) {
      try {
        const pngData = sheet.canvas.toDataURL('image/png');
        const pngBytes = await fetch(pngData).then((r) => r.arrayBuffer());
        const embedded = await pdfDoc.embedPng(pngBytes);
        page.drawImage(embedded, {
          x: (sheet.offsetX || 0) * ptScale,
          y: pageH - (sheet.offsetY || 0 + sheet.height) * ptScale,
          width: sheet.width * ptScale,
          height: sheet.height * ptScale,
        });
      } catch {
        // Skip raster embed error gracefully
      }
    }

    // Draw vector layers
    for (const layer of sheet.layers || []) {
      if (!layer.visible) continue;
      const stroke = hexToRgb01(layer.color || sheet.lineColor || '#000000');
      const ox = (sheet.offsetX || 0) + (layer.offsetX || 0);
      const oy = (sheet.offsetY || 0) + (layer.offsetY || 0);
      for (const lp of layer.plots || []) {
        const pts = lp.pts;
        if (!pts || pts.length < 3) continue;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          page.drawLine({
            start: { x: (a.x + ox) * ptScale, y: pageH - (a.y + oy) * ptScale },
            end: { x: (b.x + ox) * ptScale, y: pageH - (b.y + oy) * ptScale },
            thickness: (sheet.lineWidth || 1.4) * 0.75,
            color: stroke,
          });
        }
        const c = polygonCentroid(pts);
        page.drawText(String(lp.name), {
          x: (c.x + ox) * ptScale - 6,
          y: pageH - (c.y + oy) * ptScale - 3,
          size: 8,
          font: fontBold,
          color: stroke,
        });
      }
    }
  }

  // Draw Worked Plots as crisp vector polygons
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  for (const p of state.plots) {
    const pts = p.pts;
    if (!pts || pts.length < 3) continue;
    const stroke = hexToRgb01(p.color || '#007a63');
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      page.drawLine({
        start: { x: a.x * ptScale, y: pageH - a.y * ptScale },
        end: { x: b.x * ptScale, y: pageH - b.y * ptScale },
        thickness: 1.6,
        color: stroke,
      });
    }
    const c = polygonCentroid(pts);
    const sqft = polygonAreaPx(pts) * ftPerPx * ftPerPx;
    const labelText = `${p.name}`;
    const areaText = `${formatAreaNumber(sqFtToArea(sqft, state.units.areaUnit, state.units), state.units.areaUnit)} ${state.units.areaUnit}`;
    page.drawText(labelText, {
      x: c.x * ptScale - 8,
      y: pageH - c.y * ptScale + 2,
      size: 9,
      font: fontBold,
      color: rgb(0.13, 0.14, 0.27),
    });
    page.drawText(areaText, {
      x: c.x * ptScale - 14,
      y: pageH - c.y * ptScale - 9,
      size: 7,
      font,
      color: stroke,
    });
  }

  // Title footer strip
  page.drawRectangle({
    x: 16,
    y: 12,
    width: pageW - 32,
    height: 24,
    color: rgb(0.95, 0.96, 0.98),
    borderColor: rgb(0.86, 0.89, 0.93),
    borderWidth: 0.6,
  });
  page.drawText(
    `BhuMitra PDF Studio  |  ${state.projectName || 'Survey Map'}  |  Scale 1:${state.scaleDenom}  |  Plots: ${state.plots.length}`,
    {
      x: 24,
      y: 20,
      size: 8.5,
      font: fontBold,
      color: rgb(0.15, 0.15, 0.36),
    },
  );

  // Page 2: Plot register table if there are worked plots
  if (state.plots.length > 0) {
    const rPage = pdfDoc.addPage([595, 842]);
    rPage.drawText('BhuMitra PDF Studio — Plot Area Register', {
      x: 40,
      y: 800,
      size: 16,
      font: fontBold,
      color: rgb(0.15, 0.15, 0.36),
    });
    rPage.drawText(
      `Project: ${state.projectName || 'Untitled'}   Scale: 1:${state.scaleDenom}   Unit: ${state.units.areaUnit}`,
      { x: 40, y: 780, size: 10, font, color: rgb(0.38, 0.41, 0.5) },
    );

    let y = 748;
    rPage.drawText('Plot', { x: 40, y, size: 9, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    rPage.drawText('Decimal', { x: 130, y, size: 9, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    rPage.drawText('Katha', { x: 205, y, size: 9, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    rPage.drawText('Sq Ft', { x: 275, y, size: 9, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    rPage.drawText('Sq M', { x: 355, y, size: 9, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    rPage.drawText('B · K · D', { x: 430, y, size: 9, font: fontBold, color: rgb(0.15, 0.15, 0.36) });
    rPage.drawLine({ start: { x: 40, y: y - 5 }, end: { x: 555, y: y - 5 }, thickness: 0.8, color: rgb(0.82, 0.85, 0.9) });
    y -= 20;

    let totalSqFt = 0;
    for (const p of state.plots) {
      if (y < 60) break;
      const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
      totalSqFt += sqft;
      const bkd = formatCompoundBKD(sqft, state.units).bkd;
      rPage.drawText(String(p.name), { x: 40, y, size: 9, font: fontBold, color: rgb(0.13, 0.14, 0.27) });
      rPage.drawText(formatAreaNumber(sqFtToArea(sqft, 'decimal', state.units), 'decimal'), { x: 130, y, size: 9, font });
      rPage.drawText(formatAreaNumber(sqFtToArea(sqft, 'katha', state.units), 'katha'), { x: 205, y, size: 9, font });
      rPage.drawText(formatAreaNumber(sqft, 'sqft'), { x: 275, y, size: 9, font });
      rPage.drawText(formatAreaNumber(sqFtToArea(sqft, 'sqm', state.units), 'sqm'), { x: 355, y, size: 9, font });
      rPage.drawText(bkd, { x: 430, y, size: 9, font });
      y -= 17;
    }

    rPage.drawLine({ start: { x: 40, y: y + 4 }, end: { x: 555, y: y + 4 }, thickness: 0.8, color: rgb(0, 0.48, 0.39) });
    rPage.drawText(`Total (${state.plots.length} plots): ${formatAreaNumber(sqFtToArea(totalSqFt, 'decimal', state.units), 'decimal')} decimal  /  ${formatAreaNumber(totalSqFt, 'sqft')} sq ft`, {
      x: 40,
      y: y - 12,
      size: 10,
      font: fontBold,
      color: rgb(0, 0.48, 0.39),
    });
  }

  const pdfBytes = await pdfDoc.save();
  const safeName = (state.projectName || 'bhumitra-map').replace(/[^a-z0-9-_]+/gi, '-');
  triggerDownload(new Blob([pdfBytes], { type: 'application/pdf' }), `${safeName}-vector.pdf`);
}

export function exportMapPng(canvas, projectName = 'bhumitra-map') {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const safeName = projectName.replace(/[^a-z0-9-_]+/gi, '-');
    triggerDownload(blob, `${safeName}-view.png`);
  }, 'image/png');
}

export function exportPlotCardPng(plot, state) {
  if (!plot) return;
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const sqft = polygonAreaPx(plot.pts) * ftPerPx * ftPerPx;
  const perimFt = polygonPerimeterPx(plot.pts) * ftPerPx;

  const w = 640, h = 420;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f1f4fa';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#27265c';
  ctx.fillRect(0, 0, w, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText(`BhuMitra PDF Studio · Plot ${plot.name}`, 24, 37);

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#dce2ee';
  ctx.lineWidth = 1.5;
  ctx.fillRect(24, 78, w - 48, h - 102);
  ctx.strokeRect(24, 78, w - 48, h - 102);

  // Draw normalized polygon on left
  const xs = plot.pts.map((p) => p.x);
  const ys = plot.pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const scale = Math.min(220 / bw, 220 / bh);
  const ox = 54 + (220 - bw * scale) / 2;
  const oy = 112 + (220 - bh * scale) / 2;

  ctx.beginPath();
  plot.pts.forEach((p, i) => {
    const px = ox + (p.x - minX) * scale;
    const py = oy + (p.y - minY) * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(0, 122, 99, 0.14)';
  ctx.fill();
  ctx.strokeStyle = '#007a63';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Metrics on right
  const rx = 315;
  ctx.fillStyle = '#606880';
  ctx.font = 'bold 12px Inter, Arial, sans-serif';
  ctx.fillText('PLOT AREA SUMMARY', rx, 118);

  const bkd = formatCompoundBKD(sqft, state.units);
  const rows = [
    ['Decimal', formatArea(sqft, 'decimal', state.units, state.lang)],
    ['Katha', formatArea(sqft, 'katha', state.units, state.lang)],
    ['Dhur', formatArea(sqft, 'dhur', state.units, state.lang)],
    ['B·K·D', bkd.bkd],
    ['Sq Ft', formatArea(sqft, 'sqft', state.units, state.lang)],
    ['Sq M', formatArea(sqft, 'sqm', state.units, state.lang)],
    ['Perimeter', formatLength(perimFt, state.units.lengthUnit, state.units, state.lang)],
    ['Scale', `1:${state.scaleDenom}`],
  ];
  let ry = 152;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#606880';
    ctx.font = '13px Inter, Arial, sans-serif';
    ctx.fillText(k, rx, ry);
    ctx.fillStyle = '#212445';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText(v, rx + 96, ry);
    ry += 28;
  }

  c.toBlob((blob) => {
    if (!blob) return;
    triggerDownload(blob, `plot-${String(plot.name).replace(/[^a-z0-9-_]+/gi, '-')}-card.png`);
  }, 'image/png');
}

export function exportCsvExcel(state) {
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  const header = [
    'Plot No.',
    'Status',
    'Sides',
    'Decimal',
    'Katha',
    'Dhur',
    'Bigha',
    'Acre',
    'Hectare',
    'Sq Ft',
    'Sq M',
    'Sq Gaj',
    'Sq Kadi',
    'Bigha-Katha-Dhur',
    `Perimeter (${state.units.lengthUnit})`,
  ];

  const rows = state.plots.map((p) => {
    const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
    const perimFt = polygonPerimeterPx(p.pts) * ftPerPx;
    return [
      p.name,
      p.locked ? 'Locked' : 'Open',
      p.pts.length,
      formatAreaNumber(sqFtToArea(sqft, 'decimal', state.units), 'decimal'),
      formatAreaNumber(sqFtToArea(sqft, 'katha', state.units), 'katha'),
      formatAreaNumber(sqFtToArea(sqft, 'dhur', state.units), 'dhur'),
      formatAreaNumber(sqFtToArea(sqft, 'bigha', state.units), 'bigha'),
      formatAreaNumber(sqFtToArea(sqft, 'acre', state.units), 'acre'),
      formatAreaNumber(sqFtToArea(sqft, 'hectare', state.units), 'hectare'),
      sqft.toFixed(1),
      sqFtToArea(sqft, 'sqm', state.units).toFixed(2),
      sqFtToArea(sqft, 'sqgaj', state.units).toFixed(2),
      sqFtToArea(sqft, 'sqkadi', state.units).toFixed(1),
      formatCompoundBKD(sqft, state.units).bkd,
      formatLength(perimFt, state.units.lengthUnit, state.units, 'en'),
    ];
  });

  // Add UTF-8 BOM for proper Excel compatibility
  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const safeName = (state.projectName || 'bhumitra').replace(/[^a-z0-9-_]+/gi, '-');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${safeName}-plot-register.csv`);
}

export function openPrintableReport(state, title = 'Calculation Report') {
  const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
  let totalSqFt = 0;

  const rowsHtml = state.plots
    .map((p) => {
      const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
      totalSqFt += sqft;
      const sides = p.pts
        .map((pt, i) => {
          const next = p.pts[(i + 1) % p.pts.length];
          return formatLength(dist(pt, next) * ftPerPx, state.units.lengthUnit, state.units, state.lang);
        })
        .join(', ');
      return `<tr>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td>${formatArea(sqft, state.units.areaUnit, state.units, state.lang)}</td>
        <td>${formatAreaNumber(sqFtToArea(sqft, 'decimal', state.units), 'decimal')}</td>
        <td>${formatAreaNumber(sqFtToArea(sqft, 'katha', state.units), 'katha')}</td>
        <td>${formatCompoundBKD(sqft, state.units).bkd}</td>
        <td>${sqft.toFixed(1)}</td>
        <td>${escapeHtml(sides)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(title)} — BhuMitra PDF Studio</title>
<style>
  body { font-family: Inter, -apple-system, Segoe UI, Arial, sans-serif; color: #212445; margin: 28px; }
  h1 { color: #27265c; margin: 0 0 6px; font-size: 22px; }
  .meta { color: #606880; font-size: 13px; margin-bottom: 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { border: 1px solid #dce2ee; padding: 8px 10px; text-align: left; }
  th { background: #f1f4fa; color: #27265c; }
  tfoot td { font-weight: 700; background: #dcf6ed; color: #00644e; }
  @media print { button { display: none; } }
</style></head>
<body>
  <button onclick="window.print()" style="float:right;padding:8px 14px;background:#007a63;color:#fff;border:0;border-radius:8px;cursor:pointer;">Print / Save PDF</button>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">Project: ${escapeHtml(state.projectName || 'Survey Map')} · Scale: 1:${state.scaleDenom} · Unit: ${escapeHtml(areaUnitLabel(state.units.areaUnit, state.lang))} · Generated: ${new Date().toLocaleString()}</div>
  <table>
    <thead><tr><th>Plot</th><th>Selected Unit</th><th>Decimal</th><th>Katha</th><th>B · K · D</th><th>Sq Ft</th><th>Side lengths</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="7">No worked plots yet.</td></tr>'}</tbody>
    <tfoot><tr><td>Total (${state.plots.length})</td><td colspan="6">${formatArea(totalSqFt, 'decimal', state.units, state.lang)} · ${formatArea(totalSqFt, 'katha', state.units, state.lang)} · ${formatArea(totalSqFt, 'sqft', state.units, state.lang)}</td></tr></tfoot>
  </table>
</body></html>`;

  const w = window.open('', '_blank', 'width=900,height=680');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
