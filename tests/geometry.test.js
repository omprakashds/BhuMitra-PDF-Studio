import test from 'node:test';
import assert from 'node:assert/strict';

import {
  dist,
  polygonAreaPx,
  polygonPerimeterPx,
  polygonCentroid,
  polygonBounds,
  pointInPolygon,
  clipPolygonByLine,
  splitPolygonByLine,
  splitPolygonByRatio,
  cornerName,
  findNearestVertex,
  feetPerPixelFromScale,
  feetPerCmFromScale,
} from '../src/geometry.js';

const square = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

test('dist calculates Euclidean distance', () => {
  assert.equal(dist({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
});

test('polygonAreaPx, perimeter, centroid, and bounds for a square', () => {
  assert.equal(polygonAreaPx(square), 10000);
  assert.equal(polygonPerimeterPx(square), 400);
  assert.deepEqual(polygonCentroid(square), { x: 50, y: 50 });
  assert.deepEqual(polygonBounds(square), {
    minX: 0,
    minY: 0,
    maxX: 100,
    maxY: 100,
    w: 100,
    h: 100,
  });
  assert.equal(polygonAreaPx([{ x: 0, y: 0 }, { x: 10, y: 0 }]), 0);
});

test('pointInPolygon detects interior and exterior points', () => {
  assert.equal(pointInPolygon({ x: 50, y: 50 }, square), true);
  assert.equal(pointInPolygon({ x: 120, y: 50 }, square), false);
  assert.equal(pointInPolygon({ x: 50, y: -5 }, square), false);
});

test('splitPolygonByLine splits a square into two equal halves', () => {
  const parts = splitPolygonByLine(square, { x: 50, y: -10 }, { x: 50, y: 110 });
  assert.ok(parts, 'expected two polygon parts');
  const [a, b] = parts;
  assert.ok(Math.abs(polygonAreaPx(a) - 5000) < 1);
  assert.ok(Math.abs(polygonAreaPx(b) - 5000) < 1);
  assert.ok(Math.abs(polygonAreaPx(a) + polygonAreaPx(b) - 10000) < 1);
});

test('splitPolygonByLine returns null when line misses polygon', () => {
  const parts = splitPolygonByLine(square, { x: 200, y: -10 }, { x: 200, y: 110 });
  assert.equal(parts, null);
});

test('clipPolygonByLine keeps requested half-plane', () => {
  const clipped = clipPolygonByLine(square, { x: 0, y: 50 }, { x: 100, y: 50 }, true);
  assert.ok(Math.abs(polygonAreaPx(clipped) - 5000) < 1);
});

test('splitPolygonByRatio preserves total area at 30/70 split', () => {
  const parts = splitPolygonByRatio(square, 0.3);
  assert.ok(parts, 'expected split parts');
  const a1 = polygonAreaPx(parts[0]);
  const a2 = polygonAreaPx(parts[1]);
  assert.ok(Math.abs(a1 + a2 - 10000) < 5);
  const ratio = Math.min(a1, a2) / 10000;
  assert.ok(Math.abs(ratio - 0.3) < 0.02, `expected ~0.3 ratio, got ${ratio}`);
});

test('cornerName maps indices to spreadsheet-style labels', () => {
  assert.equal(cornerName(0), 'A');
  assert.equal(cornerName(25), 'Z');
  assert.equal(cornerName(26), 'AA');
});

test('findNearestVertex snaps within threshold and ignores distant points', () => {
  const hit = findNearestVertex({ x: 97, y: 3 }, [square], 10);
  assert.deepEqual(hit, { x: 100, y: 0 });
  assert.equal(findNearestVertex({ x: 50, y: 50 }, [square], 10), null);
});

test('scale conversions compute real feet accurately for 1:3960', () => {
  const ftPerCm = feetPerCmFromScale(3960);
  assert.ok(Math.abs(ftPerCm - 3960 / 30.48) < 1e-6);
  const ftPerPx = feetPerPixelFromScale(3960);
  assert.ok(ftPerPx > 0);
  // 1 cm = 96 / 2.54 px
  assert.ok(Math.abs(ftPerPx * (96 / 2.54) - ftPerCm) < 1e-6);
});
