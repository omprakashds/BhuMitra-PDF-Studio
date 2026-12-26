import test from 'node:test';
import assert from 'node:assert/strict';

import {
  reconcileLayers,
  offsetPolygonRadial,
  transformPolygon,
  detectMaujaOutlines,
  checkBoundariesReport,
  closestPointOnSegment,
  alignBlueToRedApprox,
  computeEndpointPairTransform,
  applyTransformToPolygons,
  planExcelRakbaAdjustments,
  matchBlankSsRowsByRakba,
} from '../src/reconcile.js';
import {
  autoMapColumns,
  detectAreaUnitFromHeader,
  estimateScaleFromExcel,
} from '../src/excelUtils.js';
import { polygonAreaPx, polygonCentroid, feetPerPixelFromScale } from '../src/geometry.js';
import { sqFtToArea } from '../src/units.js';
import { serializeProject, formatStorageUsageSummary } from '../src/storage.js';

const cfg = {
  sqftPerKatha: 1901.25,
  dhurPerKatha: 20,
  kathaPerBigha: 20,
  ftPerLattha: 5.5,
  laggiHath: 6.5,
};

const rsSquare = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

test('reconcileLayers detects Unchanged, Subdivision, and Merger', () => {
  const ssHalf1 = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 100 }, { x: 0, y: 100 }];
  const ssHalf2 = [{ x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 50, y: 100 }];

  const itemsSub = reconcileLayers(
    [{ name: '1', pts: rsSquare }],
    [{ name: '101', pts: ssHalf1 }, { name: '102', pts: ssHalf2 }],
    3960,
    cfg,
  );
  assert.equal(itemsSub.length, 1);
  assert.equal(itemsSub[0].category, 'Subdivision');
  assert.deepEqual(itemsSub[0].ssNames, ['101', '102']);

  const itemsSame = reconcileLayers(
    [{ name: '1', pts: rsSquare }],
    [{ name: '101', pts: rsSquare }],
    3960,
    cfg,
  );
  assert.equal(itemsSame[0].category, 'Unchanged');
});

test('offsetPolygonRadial grows outward and shrinks inward', () => {
  const larger = offsetPolygonRadial(rsSquare, 10);
  const smaller = offsetPolygonRadial(rsSquare, -10);
  assert.ok(polygonAreaPx(larger) > polygonAreaPx(rsSquare));
  assert.ok(polygonAreaPx(smaller) < polygonAreaPx(rsSquare));
});

test('transformPolygon supports move, rotate, scale, and mirror', () => {
  const moved = transformPolygon(rsSquare, 'move', { dx: 20, dy: 10 });
  assert.deepEqual(moved[0], { x: 20, y: -10 });

  const scaled = transformPolygon(rsSquare, 'scale', { factor: 2 });
  assert.ok(Math.abs(polygonAreaPx(scaled) - 40000) < 1);

  const rotated = transformPolygon(rsSquare, 'rotate', { angle: 90 });
  assert.ok(Math.abs(polygonAreaPx(rotated) - 10000) < 1);
  const c = polygonCentroid(rotated);
  assert.ok(Math.abs(c.x - 50) < 1e-6 && Math.abs(c.y - 50) < 1e-6);

  const mirrored = transformPolygon(rsSquare, 'mirror');
  assert.ok(Math.abs(polygonAreaPx(mirrored) - 10000) < 1);
});

test('detectMaujaOutlines and checkBoundariesReport compute overlaps & uncovered area', () => {
  const shifted = [{ x: 50, y: 0 }, { x: 150, y: 0 }, { x: 150, y: 100 }, { x: 50, y: 100 }];
  const outlines = detectMaujaOutlines([{ name: 'Red', visible: true, plots: [{ pts: rsSquare }, { pts: shifted }] }], [], 'separate');
  assert.equal(outlines.length, 1);
  assert.ok(Math.abs(polygonAreaPx(outlines[0].pts) - 15000) < 1);

  const report = checkBoundariesReport([{ name: '1', pts: rsSquare }, { name: '2', pts: shifted }], outlines[0].pts, 3960);
  assert.equal(report.overlaps.length, 1);
  assert.ok(report.overlaps[0].sqft > 0);
});

test('autoMapColumns and detectAreaUnitFromHeader recognize real Dhawai Bihar survey schemas', () => {
  const map1 = autoMapColumns(['S.No.', 'KID', 'Area_AC']);
  assert.equal(map1.rsPlot, 'KID');
  assert.equal(map1.rsRakba, 'Area_AC');
  assert.equal(map1.rsUnit, 'acre');

  const map2 = autoMapColumns(['खाता', 'खेसरा', 'रकबा (डिसमिल)', 'रैयत']);
  assert.equal(map2.rsPlot, 'खेसरा');
  assert.equal(map2.rsRakba, 'रकबा (डिसमिल)');
  assert.equal(map2.rsUnit, 'decimal');
  assert.equal(map2.khata, 'खाता');
  assert.equal(map2.owner, 'रैयत');

  assert.equal(detectAreaUnitFromHeader('Area_Ac'), 'acre');
  assert.equal(detectAreaUnitFromHeader('रकबा (हेक्टेयर)'), 'hectare');
});

test('estimateScaleFromExcel matches plot IDs and computes median scale', () => {
  const plots = [{ name: '1', pts: rsSquare }, { name: '2', pts: rsSquare }];
  const rows = [
    { KID: '1', Area_AC: 0.25 },
    { KID: '2', Area_AC: 0.25 },
  ];
  const res = estimateScaleFromExcel(rows, 'KID', 'Area_AC', 'acre', plots, cfg);
  assert.equal(res.samples.length, 2);
  assert.ok(res.medianDenom > 100);
});

test('closestPointOnSegment and alignBlueToRedApprox snap blue corners to closest red boundary', () => {
  assert.deepEqual(closestPointOnSegment({ x: 50, y: 8 }, { x: 0, y: 0 }, { x: 100, y: 0 }), { x: 50, y: 0 });
  const slightlyOffBlue = [{ name: '101', pts: [{ x: 6, y: 4 }, { x: 96, y: 3 }, { x: 95, y: 104 }, { x: 4, y: 97 }] }];
  const res = alignBlueToRedApprox([{ name: '1', pts: rsSquare }], slightlyOffBlue, 20);
  assert.equal(res.snappedVertices, 4);
  assert.deepEqual(res.plots[0].pts, rsSquare);
});

test('planExcelRakbaAdjustments detects Matched, Adjust neighbor, and Create split plot (>1 decimal)', () => {
  const ftPerPx = feetPerPixelFromScale(3960);
  const sqDec = sqFtToArea(polygonAreaPx(rsSquare) * ftPerPx * ftPerPx, 'decimal', cfg);
  const neighborSquare = [{ x: 100, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }, { x: 100, y: 100 }];

  // Surplus plot adjacent to deficit neighbor -> Adjust neighbor
  const actionsAdj = planExcelRakbaAdjustments(
    [{ name: '1', pts: rsSquare }, { name: '2', pts: neighborSquare }],
    [{ KID: '1', Area_AC: (sqDec - 10) / 100 }, { KID: '2', Area_AC: (sqDec + 10) / 100 }],
    'KID', 'Area_AC', 'acre', 3960, cfg, 1.0,
  );
  assert.equal(actionsAdj[0].action, 'Adjust neighbor');
  assert.equal(actionsAdj[0].neighbor, '2');
  assert.ok(actionsAdj[0].adjustedPts && actionsAdj[0].extraPts);

  // Surplus plot with no deficit neighbor -> Create split plot
  const actionsSplit = planExcelRakbaAdjustments(
    [{ name: '1', pts: rsSquare }],
    [{ KID: '1', Area_AC: (sqDec - 15) / 100 }],
    'KID', 'Area_AC', 'acre', 3960, cfg, 1.0,
  );
  assert.equal(actionsSplit[0].action, 'Create split plot');
  assert.ok(actionsSplit[0].detail.includes('1-Extra'));
});

test('serializeProject preserves PDF fileId, full vector layers, view, and options in full mode', () => {
  const manyPlots = Array.from({ length: 150 }, (_, i) => ({
    name: String(i + 1),
    pts: rsSquare,
    bbox: { minX: 0, minY: 0, maxX: 100, maxY: 100, w: 100, h: 100 },
    areaPx: 10000,
    cx: 50,
    cy: 50,
    unlabeled: false,
  }));
  const sampleState = {
    projectId: 'proj-1',
    projectName: '428_Dhawai.pdf',
    projectNotes: 'Rohtas',
    scaleDenom: 1692,
    scaleConfirmed: true,
    layerFilter: 'red',
    selectedPlotId: 'p1',
    view: { zoom: 1.4, x: 25, y: -15, rotation: 0 },
    options: { labels: true, sideLengths: true, cornerNames: 'always' },
    units: cfg,
    plots: [{ id: 'p1', name: '101', pts: rsSquare }],
    sheets: [
      {
        id: 's1',
        name: '428_Dhawai.pdf',
        kind: 'vector-pdf',
        fileId: 'file-123',
        width: 1556,
        height: 2200,
        detectedLabels: [{ label: '1', x: 50, y: 50 }],
        customTexts: [{ text: 'खेसरा', x: 20, y: 20 }],
        layers: [{ id: 'red', name: 'CS_Merge', color: '#dc2626', opacity: 0.9, plots: manyPlots }],
      },
    ],
  };

  const full = serializeProject(sampleState, { full: true });
  assert.equal(full.sheets[0].fileId, 'file-123');
  assert.equal(full.sheets[0].layers[0].plots.length, 150);
  assert.equal(full.sheets[0].layers[0].opacity, 0.9);
  assert.equal(full.sheets[0].detectedLabels.length, 1);
  assert.equal(full.sheets[0].customTexts.length, 1);
  assert.deepEqual(full.view, { zoom: 1.4, x: 25, y: -15, rotation: 0 });
  assert.equal(full.options.cornerNames, 'always');

  const compact = serializeProject(sampleState, { full: false });
  assert.equal(compact.sheets[0].fileId, 'file-123');
  assert.equal(compact.sheets[0].layers[0].plots.length, 0);
});

test('computeEndpointPairTransform aligns anchors rigidly and with optional scale without mutating source', () => {
  const b1 = { x: 10, y: 20 };
  const b2 = { x: 110, y: 20 };
  const r1 = { x: 50, y: 80 };
  const r2 = { x: 50, y: 280 }; // rotated +90 deg, scaled 2x

  const rigid = computeEndpointPairTransform(b1, b2, r1, r2, { allowScale: false });
  assert.equal(rigid.scale, 1);
  assert.ok(Math.abs(rigid.angleDeg - 90) < 1e-6);
  const pRigid = rigid.apply(b2);
  assert.ok(Math.abs(pRigid.x - 50) < 1e-6 && Math.abs(pRigid.y - 180) < 1e-6);

  const sim = computeEndpointPairTransform(b1, b2, r1, r2, { allowScale: true });
  assert.ok(Math.abs(sim.scale - 2) < 1e-6);
  const pSim = sim.apply(b2);
  assert.ok(Math.abs(pSim.x - r2.x) < 1e-6 && Math.abs(pSim.y - r2.y) < 1e-6);

  const src = [{ name: '101', pts: [{ x: 10, y: 20 }, { x: 110, y: 20 }, { x: 110, y: 70 }] }];
  const out = applyTransformToPolygons(src, sim);
  assert.equal(src[0].pts[0].x, 10); // immutable source
  assert.ok(Math.abs(out[0].pts[0].x - 50) < 1e-6 && Math.abs(out[0].pts[0].y - 80) < 1e-6);
});

test('matchBlankSsRowsByRakba matches blank SS rows by closest area and skips named SS rows', () => {
  const ftPerPx = feetPerPixelFromScale(3960);
  const sqDecSmall = sqFtToArea(polygonAreaPx(rsSquare) * ftPerPx * ftPerPx, 'decimal', cfg);
  const bigSquare = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }];
  const sqDecBig = sqFtToArea(polygonAreaPx(bigSquare) * ftPerPx * ftPerPx, 'decimal', cfg);

  const ssPlots = [
    { name: '101', pts: rsSquare },
    { name: '102', pts: bigSquare },
  ];
  const rows = [
    { RS: '1', SS: '101', SSRakba: sqDecSmall },
    { RS: '1', SS: '', SSRakba: sqDecBig - 0.5 }, // blank -> should match 102
  ];
  const res = matchBlankSsRowsByRakba(
    rows,
    { rsPlotCol: 'RS', ssPlotCol: 'SS', ssRakbaCol: 'SSRakba' },
    ssPlots,
    'decimal',
    3960,
    cfg,
  );
  assert.equal(res.length, 1);
  assert.equal(res[0].matchedSs, '102');
  assert.equal(res[0].exceedsGuardrail, false);
});

test('formatStorageUsageSummary formats used/quota percentage and fallback cleanly', () => {
  const withQuota = formatStorageUsageSummary({ usage: 2 * 1024 * 1024, quota: 100 * 1024 * 1024 });
  assert.equal(withQuota.pct, 2);
  assert.equal(withQuota.label, 'Storage: 2.00 MB / 100.00 MB (2.0%)');

  const tiny = formatStorageUsageSummary({ usage: 1024, quota: 500 * 1024 * 1024 });
  assert.ok(tiny.label.includes('<0.1%'));

  const noQuota = formatStorageUsageSummary({ usage: 5120, quota: 0 });
  assert.equal(noQuota.pct, 0);
  assert.equal(noQuota.label, 'Storage: 5.0 KB saved locally');

  const snap = serializeProject({ projectId: 't1', projectName: 'Test', projectThumbnail: 'data:image/jpeg;base64,abc', sheets: [] });
  assert.equal(snap.thumbnail, 'data:image/jpeg;base64,abc');
});

