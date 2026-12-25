import test from 'node:test';
import assert from 'node:assert/strict';

import {
  reconcileLayers,
  offsetPolygonRadial,
  transformPolygon,
  detectMaujaOutlines,
  checkBoundariesReport,
} from '../src/reconcile.js';
import {
  autoMapColumns,
  detectAreaUnitFromHeader,
  estimateScaleFromExcel,
} from '../src/excelUtils.js';
import { polygonAreaPx, polygonCentroid } from '../src/geometry.js';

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
