// Length & land area units, laggi presets, converters, and shape area calculators

export const SQFT_PER_DECIMAL = 435.6;
export const SQFT_PER_ACRE = 43560;
export const SQFT_PER_HECTARE = 107639.104167;
export const SQFT_PER_SQM = 10.7639104167;
export const SQFT_PER_SQGAJ = 9;
export const SQFT_PER_SQKADI = 0.66 * 0.66; // 0.4356 sq ft

export const LENGTH_UNITS = [
  { id: 'm', label: 'metre', labelHi: 'मीटर', short: 'm', toFeet: 3.280839895 },
  { id: 'ft', label: 'feet', labelHi: 'फीट', short: 'ft', toFeet: 1 },
  { id: 'in', label: 'inch', labelHi: 'इंच', short: 'in', toFeet: 1 / 12 },
  { id: 'gaj', label: 'gaj (yard)', labelHi: 'गज (यार्ड)', short: 'gaj', toFeet: 3 },
  { id: 'kadi', label: 'kadi (7.92 in, 100 per zarib)', labelHi: 'कड़ी (7.92 इंच)', short: 'kadi', toFeet: 0.66 },
  { id: 'link', label: 'link (= kadi, 0.66 ft)', labelHi: 'लिंक (= कड़ी)', short: 'link', toFeet: 0.66 },
  { id: 'zarib', label: 'zarib / jarib / chain (66 ft)', labelHi: 'जरीब / चेन (66 फीट)', short: 'zarib', toFeet: 66 },
  { id: 'lattha', label: 'lattha (5.5 ft, editable)', labelHi: 'लट्ठा (संपादन योग्य)', short: 'lattha', toFeet: 5.5 },
  { id: 'km', label: 'kilometre', labelHi: 'किलोमीटर', short: 'km', toFeet: 3280.839895 },
];

export const AREA_UNITS = [
  { id: 'decimal', label: 'decimal', labelHi: 'डिसमिल' },
  { id: 'katha', label: 'katha', labelHi: 'कट्ठा' },
  { id: 'dhur', label: 'dhur', labelHi: 'धुर' },
  { id: 'bigha', label: 'bigha', labelHi: 'बीघा' },
  { id: 'acre', label: 'acre', labelHi: 'एकड़' },
  { id: 'hectare', label: 'hectare', labelHi: 'हेक्टेयर' },
  { id: 'sqm', label: 'sq m', labelHi: 'वर्ग मीटर' },
  { id: 'sqft', label: 'sq ft', labelHi: 'वर्ग फीट' },
  { id: 'sqgaj', label: 'sq gaj', labelHi: 'वर्ग गज' },
  { id: 'sqkadi', label: 'sq kadi', labelHi: 'वर्ग कड़ी' },
];

export const KATHA_PRESETS = [
  {
    id: 'laggi_6_5',
    label: 'Laggi 6.5 hath (9 ft 9 in) · 1 katha = 1901.25 sq ft = 4.365 decimal',
    sqftPerKatha: 1901.25,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 6.5,
  },
  {
    id: 'laggi_6',
    label: 'Laggi 6 hath (9 ft 0 in) · 1 katha = 1620 sq ft = 3.719 decimal',
    sqftPerKatha: 1620,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 6,
  },
  {
    id: 'laggi_5_5',
    label: 'Laggi 5.5 hath (8 ft 3 in) · 1 katha = 1361.25 sq ft = 3.125 decimal',
    sqftPerKatha: 1361.25,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 5.5,
  },
  {
    id: 'laggi_7',
    label: 'Laggi 7 hath (10 ft 6 in) · 1 katha = 2205 sq ft = 5.062 decimal',
    sqftPerKatha: 2205,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 7,
  },
  {
    id: 'dec_4',
    label: '1 katha = 4 decimal · 1742.4 sq ft (laggi 9 ft 4 in)',
    sqftPerKatha: 1742.4,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 6.22,
  },
  {
    id: 'bihar_720',
    label: 'Bihar (some districts) · 1 katha = 720 sq ft',
    sqftPerKatha: 720,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 4,
  },
  {
    id: 'jharkhand_720',
    label: 'Jharkhand · 1 katha = 720 sq ft',
    sqftPerKatha: 720,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 4,
  },
  {
    id: 'wb_720',
    label: 'West Bengal · 1 katha = 720 sq ft, 20 katha = 1 bigha',
    sqftPerKatha: 720,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 4,
  },
  {
    id: 'assam_2880',
    label: 'Assam · 1 katha = 2880 sq ft, 5 katha = 1 bigha',
    sqftPerKatha: 2880,
    dhurPerKatha: 20,
    kathaPerBigha: 5,
    laggiHath: 8,
  },
  {
    id: 'custom',
    label: 'Custom (edit values below)',
    sqftPerKatha: 1901.25,
    dhurPerKatha: 20,
    kathaPerBigha: 20,
    laggiHath: 6.5,
  },
];

export const CALCULATOR_SHAPES = [
  { id: 'quad_diag', label: '4 sides + 1 diagonal (exact)' },
  { id: 'quad_avg', label: '4 sides, amin average method' },
  { id: 'tri_3', label: 'Triangle, 3 sides' },
  { id: 'tri_right', label: 'Right-angle triangle, 2 legs' },
  { id: 'tri_bh', label: 'Triangle, base and height' },
  { id: 'square', label: 'Square' },
  { id: 'rect', label: 'Rectangle' },
  { id: 'trap_legs', label: 'Trapezium: 2 parallel sides + 2 legs' },
  { id: 'trap_h', label: 'Trapezium: 2 parallel sides + height' },
];

export function lengthToFeet(val, unitId, unitConfig) {
  if (unitId === 'lattha') return val * (Number(unitConfig?.ftPerLattha) || 5.5);
  const u = LENGTH_UNITS.find((x) => x.id === unitId) || LENGTH_UNITS[1];
  return val * u.toFeet;
}

export function feetToLength(feet, unitId, unitConfig) {
  if (unitId === 'lattha') return feet / (Number(unitConfig?.ftPerLattha) || 5.5);
  const u = LENGTH_UNITS.find((x) => x.id === unitId) || LENGTH_UNITS[1];
  return feet / u.toFeet;
}

export function lengthShortLabel(unitId, lang = 'en') {
  const u = LENGTH_UNITS.find((x) => x.id === unitId) || LENGTH_UNITS[1];
  return lang === 'hi' ? u.labelHi.split(' ')[0] : u.short;
}

export function areaUnitLabel(unitId, lang = 'en') {
  const u = AREA_UNITS.find((x) => x.id === unitId) || AREA_UNITS[0];
  return lang === 'hi' ? u.labelHi : u.label;
}

export function areaToSqFt(val, unitId, cfg) {
  const sqftPerKatha = Number(cfg.sqftPerKatha) || 1901.25;
  const dhurPerKatha = Number(cfg.dhurPerKatha) || 20;
  const kathaPerBigha = Number(cfg.kathaPerBigha) || 20;
  switch (unitId) {
    case 'decimal': return val * SQFT_PER_DECIMAL;
    case 'katha': return val * sqftPerKatha;
    case 'dhur': return val * (sqftPerKatha / dhurPerKatha);
    case 'bigha': return val * sqftPerKatha * kathaPerBigha;
    case 'acre': return val * SQFT_PER_ACRE;
    case 'hectare': return val * SQFT_PER_HECTARE;
    case 'sqm': return val * SQFT_PER_SQM;
    case 'sqft': return val;
    case 'sqgaj': return val * SQFT_PER_SQGAJ;
    case 'sqkadi': return val * SQFT_PER_SQKADI;
    default: return val * SQFT_PER_DECIMAL;
  }
}

export function sqFtToArea(sqft, unitId, cfg) {
  const sqftPerKatha = Number(cfg.sqftPerKatha) || 1901.25;
  const dhurPerKatha = Number(cfg.dhurPerKatha) || 20;
  const kathaPerBigha = Number(cfg.kathaPerBigha) || 20;
  switch (unitId) {
    case 'decimal': return sqft / SQFT_PER_DECIMAL;
    case 'katha': return sqft / sqftPerKatha;
    case 'dhur': return sqft / (sqftPerKatha / dhurPerKatha);
    case 'bigha': return sqft / (sqftPerKatha * kathaPerBigha);
    case 'acre': return sqft / SQFT_PER_ACRE;
    case 'hectare': return sqft / SQFT_PER_HECTARE;
    case 'sqm': return sqft / SQFT_PER_SQM;
    case 'sqft': return sqft;
    case 'sqgaj': return sqft / SQFT_PER_SQGAJ;
    case 'sqkadi': return sqft / SQFT_PER_SQKADI;
    default: return sqft / SQFT_PER_DECIMAL;
  }
}

export function formatAreaNumber(val, unitId) {
  if (!Number.isFinite(val)) return '—';
  if (unitId === 'hectare' || unitId === 'acre' || unitId === 'bigha') return val.toFixed(4);
  if (unitId === 'decimal' || unitId === 'katha') return val.toFixed(3);
  if (unitId === 'dhur' || unitId === 'sqm' || unitId === 'sqgaj') return val.toFixed(2);
  return val.toLocaleString('en-IN', { maximumFractionDigits: 1 });
}

export function formatArea(sqft, unitId, cfg, lang = 'en') {
  const val = sqFtToArea(sqft, unitId, cfg);
  return `${formatAreaNumber(val, unitId)} ${areaUnitLabel(unitId, lang)}`;
}

export function formatLength(feet, unitId, cfg, lang = 'en') {
  if (!Number.isFinite(feet)) return '—';
  const val = feetToLength(feet, unitId, cfg);
  const dec = val >= 100 ? 1 : 2;
  return `${val.toFixed(dec)} ${lengthShortLabel(unitId, lang)}`;
}

export function formatCompoundBKD(sqft, cfg) {
  const sqftPerKatha = Number(cfg.sqftPerKatha) || 1901.25;
  const dhurPerKatha = Number(cfg.dhurPerKatha) || 20;
  const kathaPerBigha = Number(cfg.kathaPerBigha) || 20;
  const totalDhur = sqft / (sqftPerKatha / dhurPerKatha);
  const totalKatha = Math.floor(totalDhur / dhurPerKatha);
  const bigha = Math.floor(totalKatha / kathaPerBigha);
  const katha = totalKatha - bigha * kathaPerBigha;
  const dhur = totalDhur - totalKatha * dhurPerKatha;
  return {
    bkd: `${bigha} · ${katha} · ${dhur.toFixed(2)}`,
    kd: `${totalKatha} · ${dhur.toFixed(2)}`,
  };
}

export function formatFeetInches(feet) {
  const wholeFt = Math.floor(feet);
  const inches = Math.round((feet - wholeFt) * 12);
  if (inches === 12) return `${(wholeFt + 1).toLocaleString('en-IN')} ft 0 in`;
  return `${wholeFt.toLocaleString('en-IN')} ft ${inches} in`;
}

export function heronArea(a, b, c) {
  const s = (a + b + c) / 2;
  const inside = s * (s - a) * (s - b) * (s - c);
  return inside > 0 ? Math.sqrt(inside) : 0;
}

// Compute shape area (sq ft) and sample polygon coordinates in feet
export function calculateShape(shapeId, vals, lengthUnit, cfg) {
  const f = (k) => {
    const v = parseFloat(vals[k]);
    return Number.isFinite(v) && v > 0 ? lengthToFeet(v, lengthUnit, cfg) : 0;
  };

  let areaSqFt = 0;
  let ptsFt = []; // [{x, y}] in feet

  if (shapeId === 'quad_diag') {
    const n = f('n'), e = f('e'), s = f('s'), w = f('w'), d = f('d');
    if (n && e && s && w && d) {
      const a1 = heronArea(n, e, d);
      const a2 = heronArea(w, s, d);
      if (a1 > 0 && a2 > 0) {
        areaSqFt = a1 + a2;
        // Place NW at (0,0), NE at (n,0)
        const cosNE = (n * n + d * d - e * e) / (2 * n * d);
        const sinNE = Math.sqrt(Math.max(0, 1 - cosNE * cosNE));
        const se = { x: d * cosNE, y: d * sinNE };
        // Find SW from NW (0,0) distance w and SE distance s
        const dist = d;
        const a = (w * w - s * s + dist * dist) / (2 * dist);
        const h = Math.sqrt(Math.max(0, w * w - a * a));
        const ux = se.x / dist, uy = se.y / dist;
        const px = a * ux, py = a * uy;
        const sw = { x: px - h * uy, y: py + h * ux };
        ptsFt = [{ x: 0, y: 0 }, { x: n, y: 0 }, se, sw];
      }
    }
  } else if (shapeId === 'quad_avg') {
    const n = f('n'), e = f('e'), s = f('s'), w = f('w');
    if (n && e && s && w) {
      const avgW = (n + s) / 2;
      const avgH = (e + w) / 2;
      areaSqFt = avgW * avgH;
      ptsFt = [{ x: 0, y: 0 }, { x: avgW, y: 0 }, { x: avgW, y: avgH }, { x: 0, y: avgH }];
    }
  } else if (shapeId === 'tri_3') {
    const a = f('a'), b = f('b'), c = f('c');
    if (a && b && c) {
      areaSqFt = heronArea(a, b, c);
      if (areaSqFt > 0) {
        const x = (a * a + b * b - c * c) / (2 * a);
        const y = Math.sqrt(Math.max(0, b * b - x * x));
        ptsFt = [{ x: 0, y: 0 }, { x: a, y: 0 }, { x, y }];
      }
    }
  } else if (shapeId === 'tri_right') {
    const b = f('b'), h = f('h');
    if (b && h) {
      areaSqFt = 0.5 * b * h;
      ptsFt = [{ x: 0, y: 0 }, { x: b, y: 0 }, { x: 0, y: h }];
    }
  } else if (shapeId === 'tri_bh') {
    const b = f('b'), h = f('h');
    if (b && h) {
      areaSqFt = 0.5 * b * h;
      ptsFt = [{ x: 0, y: 0 }, { x: b, y: 0 }, { x: b * 0.4, y: h }];
    }
  } else if (shapeId === 'square') {
    const a = f('a');
    if (a) {
      areaSqFt = a * a;
      ptsFt = [{ x: 0, y: 0 }, { x: a, y: 0 }, { x: a, y: a }, { x: 0, y: a }];
    }
  } else if (shapeId === 'rect') {
    const l = f('l'), w = f('w');
    if (l && w) {
      areaSqFt = l * w;
      ptsFt = [{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: w }, { x: 0, y: w }];
    }
  } else if (shapeId === 'trap_legs') {
    const p1 = f('p1'), p2 = f('p2'), l1 = f('l1'), l2 = f('l2');
    if (p1 && p2 && l1 && l2 && p1 !== p2) {
      const diff = Math.abs(p1 - p2);
      const triA = heronArea(diff, l1, l2);
      if (triA > 0) {
        const h = (2 * triA) / diff;
        areaSqFt = 0.5 * (p1 + p2) * h;
        const off = Math.sqrt(Math.max(0, l1 * l1 - h * h));
        ptsFt = [{ x: 0, y: 0 }, { x: p1, y: 0 }, { x: off + p2, y: h }, { x: off, y: h }];
      }
    }
  } else if (shapeId === 'trap_h') {
    const p1 = f('p1'), p2 = f('p2'), h = f('h');
    if (p1 && p2 && h) {
      areaSqFt = 0.5 * (p1 + p2) * h;
      const off = (p1 - p2) / 2;
      ptsFt = [{ x: 0, y: 0 }, { x: p1, y: 0 }, { x: p1 - off, y: h }, { x: off, y: h }];
    }
  }

  return { areaSqFt, ptsFt };
}
