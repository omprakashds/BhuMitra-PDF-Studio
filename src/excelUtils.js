// Excel / CSV parsing, template downloads, Excel scale estimator, and separate Excel records store (SheetJS)

import * as XLSX from 'xlsx';
import { polygonAreaPx, PX_PER_CM, normalizeDigits } from './geometry.js';
import { areaToSqFt } from './units.js';

const RECORDS_KEY = 'bhumitra_excel_records_v1';

export function loadExcelRecords() {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveExcelRecords(rows) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(rows));
  } catch {
    // ignore quota errors
  }
}

export async function parseSpreadsheetFile(file, preferredSheet = null) {
  if (!file) throw new Error('No file selected.');
  if (file.size > 8 * 1024 * 1024) throw new Error('File exceeds 8 MB limit.');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetNames = wb.SheetNames || [];
  const sheetName =
    preferredSheet && sheetNames.includes(preferredSheet)
      ? preferredSheet
      : sheetNames.find((n) => /input|data|जमाबंदी|खेसरा/i.test(n)) || sheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const headers = rows.length ? Object.keys(rows[0]) : [];
  return { sheetName, sheetNames, headers, rows };
}

export function detectAreaUnitFromHeader(header = '') {
  const h = String(header).trim().toLowerCase();
  if (/_ac\b|\bacre|एकड़/.test(h)) return 'acre';
  if (/\bha\b|hectare|हेक्टेयर/.test(h)) return 'hectare';
  if (/katha|कट्ठा/.test(h)) return 'katha';
  if (/sq\.?\s*m|मीटर/.test(h)) return 'sqm';
  if (/sq\.?\s*ft|फीट/.test(h)) return 'sqft';
  return 'decimal';
}

export function autoMapColumns(headers) {
  const find = (patterns) =>
    headers.find((h) => patterns.some((re) => re.test(String(h).trim().toLowerCase()))) || '';
  const rsPlot = find([
    /rs.*plot/, /rs.*khesra/, /पुराना.*खेसरा/, /old.*plot/,
    /^kid$/, /parcel.?id/, /^khesra/, /^खेसरा/, /^plot/, /^no\.?$/,
  ]);
  const rsRakba = find([
    /rs.*rakba/, /rs.*area/, /old.*area/,
    /area.?ac/, /रकबा.*डिसमिल/, /^rakba/, /^रकबा/, /^area/, /decimal/,
  ]);
  return {
    rsPlot,
    rsRakba,
    rsUnit: detectAreaUnitFromHeader(rsRakba),
    ssPlot: find([/ss.*plot/, /ss.*khesra/, /नया.*खेसरा/, /new.*plot/]),
    ssRakba: find([/ss.*rakba/, /ss.*area/, /new.*area/]),
    khata: find([/khata/, /खाता/]),
    owner: find([/owner/, /raiyat/, /name/, /रैयत/]),
  };
}

export function downloadExcelTemplate(format = 'xlsx', kind = 'mapping') {
  const rows =
    kind === 'records'
      ? [
          { Khesra: '101', Khata: '12', Rakba: 12.5, Owner: 'Sample Raiyat', Remarks: '' },
          { Khesra: '102', Khata: '12', Rakba: 8.25, Owner: 'Sample Raiyat', Remarks: '' },
        ]
      : [
          { 'RS Plot': '1', 'RS Rakba': 12.5, 'SS Plot': '101', 'SS Rakba': 12.4 },
          { 'RS Plot': '2', 'RS Rakba': 18.0, 'SS Plot': '102', 'SS Rakba': 9.0 },
        ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Plots');
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bhumitra-${kind}-template.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    XLSX.writeFile(wb, `bhumitra-${kind}-template.xlsx`);
  }
}

export function exportReconciliationXlsx(items, filename = 'rs-ss-reconciliation.xlsx') {
  const rows = items.map((it) => ({
    'RS Plot': it.rsName,
    Category: it.category,
    'RS Area (dec)': it.rsDec.toFixed(3),
    'SS Matches': it.ssNames.join(', '),
    'SS Total Area (dec)': it.ssDec.toFixed(3),
    'Delta (dec)': (it.ssDec - it.rsDec).toFixed(3),
    Decision: it.decision || 'Review match',
    Note: it.note || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Reconciliation');
  XLSX.writeFile(wb, filename);
}

// Compute median implied survey scale 1:N by matching Excel rows (plot no + rakba) to vector layer polygons
export function estimateScaleFromExcel(rows, plotCol, rakbaCol, unitId, layerPlots, unitCfg) {
  const byName = new Map();
  for (const p of layerPlots || []) {
    const key = normalizeDigits(p.name).trim().toLowerCase();
    if (key && !byName.has(key)) byName.set(key, p);
  }

  const samples = [];
  for (const r of rows) {
    const pName = normalizeDigits(String(r[plotCol] ?? '')).trim().toLowerCase();
    const rawVal = parseFloat(normalizeDigits(String(r[rakbaCol] ?? '')).replace(/[^0-9.]/g, ''));
    if (!pName || !(rawVal > 0)) continue;
    const match = byName.get(pName);
    if (!match) continue;
    const areaPx = polygonAreaPx(match.pts);
    if (areaPx <= 1) continue;
    const targetSqFt = areaToSqFt(rawVal, unitId, unitCfg);
    const ftPerPx = Math.sqrt(targetSqFt / areaPx);
    const denom = Math.max(1, Math.round(ftPerPx * 30.48 * PX_PER_CM));
    samples.push({ plot: match.name, rakba: rawVal, areaPx, impliedDenom: denom });
  }

  if (!samples.length) return { medianDenom: null, samples: [] };
  const sorted = samples.map((s) => s.impliedDenom).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianDenom =
    sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
  return { medianDenom, samples };
}
