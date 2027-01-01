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
  normalizeDigits,
  isPlotLabel,
  incrementLabelText,
  intersectPolygons,
  intersectPolygonComponents,
  mergePolygonsHull,
  cornerAnglesDeg,
  triangulationAreaPx,
  splitPolygonIntoN,
  splitPolygonByWeights,
  findNearestMidpoint,
  findNearestEdgeSnap,
  applyAngleConstraint,
  findNearestMidpointHandle,
  insertPolygonVertexAt,
  findSharedVertexMatches,
  findOriginalSheetLabels,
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

test('normalizeDigits converts Devanagari digits to ASCII', () => {
  assert.equal(normalizeDigits('१७४७, ९९४'), '1747, 994');
  assert.equal(normalizeDigits('Plot 101'), 'Plot 101');
});

test('intersectPolygons computes exact overlap area for overlapping squares', () => {
  const shifted = [
    { x: 50, y: 50 },
    { x: 150, y: 50 },
    { x: 150, y: 150 },
    { x: 50, y: 150 },
  ];
  const inter = intersectPolygons(square, shifted);
  assert.ok(inter.length >= 4);
  assert.ok(Math.abs(polygonAreaPx(inter) - 2500) < 2);

  const disjoint = [
    { x: 200, y: 200 },
    { x: 250, y: 200 },
    { x: 250, y: 250 },
    { x: 200, y: 250 },
  ];
  assert.equal(intersectPolygons(square, disjoint).length, 0);
});

test('isPlotLabel accepts ASCII and Devanagari plot numbers without matching prose', () => {
  assert.equal(isPlotLabel('1747'), true);
  assert.equal(isPlotLabel('१७४७'), true);
  assert.equal(isPlotLabel('१२३A'), true);
  assert.equal(isPlotLabel('17A'), true);
  assert.equal(isPlotLabel('plot 17'), false);
  assert.equal(isPlotLabel('123456'), false);
});

test('concave polygon intersection preserves area across disconnected overlap pieces', () => {
  const concave = [
    { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 20 },
    { x: 20, y: 20 }, { x: 20, y: 80 }, { x: 100, y: 80 },
    { x: 100, y: 100 }, { x: 0, y: 100 },
  ];
  const bar = [
    { x: 50, y: -10 }, { x: 120, y: -10 },
    { x: 120, y: 110 }, { x: 50, y: 110 },
  ];
  const pieces = intersectPolygonComponents(concave, bar);
  assert.ok(pieces.length > 1);
  assert.ok(Math.abs(pieces.reduce((sum, piece) => sum + polygonAreaPx(piece), 0) - 2000) < 1);
});

test('mergePolygonsHull wraps adjacent squares into one parcel', () => {
  const rightSq = [
    { x: 100, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 100 },
    { x: 100, y: 100 },
  ];
  const merged = mergePolygonsHull([square, rightSq]);
  assert.ok(Math.abs(polygonAreaPx(merged) - 20000) < 1);
});

test('cornerAnglesDeg and triangulationAreaPx verify square geometry', () => {
  const angles = cornerAnglesDeg(square);
  assert.equal(angles.length, 4);
  angles.forEach((a) => assert.ok(Math.abs(a - 90) < 1e-6));
  assert.ok(Math.abs(triangulationAreaPx(square) - 10000) < 1e-6);
});

test('splitPolygonIntoN divides a square into 3 equal-area pieces', () => {
  const parts = splitPolygonIntoN(square, 3);
  assert.equal(parts.length, 3);
  const total = parts.reduce((s, p) => s + polygonAreaPx(p), 0);
  assert.ok(Math.abs(total - 10000) < 10);
  parts.forEach((p) => assert.ok(Math.abs(polygonAreaPx(p) - 10000 / 3) < 200));
});

test('splitPolygonByWeights divides a square in 1:1:2 ratio along requested cut axis', () => {
  const partsH = splitPolygonByWeights(square, [1, 1, 2], 'horizontal');
  assert.equal(partsH.length, 3);
  assert.ok(Math.abs(polygonAreaPx(partsH[0]) - 2500) < 50);
  assert.ok(Math.abs(polygonAreaPx(partsH[1]) - 2500) < 50);
  assert.ok(Math.abs(polygonAreaPx(partsH[2]) - 5000) < 50);

  const partsV = splitPolygonByWeights(square, [3, 1], 'vertical');
  assert.equal(partsV.length, 2);
  assert.ok(Math.abs(polygonAreaPx(partsV[0]) - 7500) < 50);
  assert.ok(Math.abs(polygonAreaPx(partsV[1]) - 2500) < 50);
});

test('findNearestMidpoint snaps to closest edge midpoint within threshold', () => {
  const hit = findNearestMidpoint({ x: 52, y: 3 }, [square], 10);
  assert.deepEqual(hit, { x: 50, y: 0 });
  assert.equal(findNearestMidpoint({ x: 50, y: 50 }, [square], 10), null);
});

test('findNearestEdgeSnap supports center, inside, and outside edge snapping', () => {
  const center = findNearestEdgeSnap({ x: 40, y: 2 }, [square], 10, 'center', 2);
  assert.ok(center && Math.abs(center.x - 40) < 1e-6 && Math.abs(center.y - 0) < 1e-6);

  const inside = findNearestEdgeSnap({ x: 40, y: 2 }, [square], 10, 'inside', 2);
  assert.ok(inside && Math.abs(inside.x - 40) < 1e-6 && Math.abs(inside.y - 2) < 1e-6);

  const outside = findNearestEdgeSnap({ x: 40, y: 2 }, [square], 10, 'outside', 2);
  assert.ok(outside && Math.abs(outside.x - 40) < 1e-6 && Math.abs(outside.y + 2) < 1e-6);
});

test('applyAngleConstraint snaps to Ortho 90°, Polar 45°, and Polar 30° increments', () => {
  const anchor = { x: 0, y: 0 };
  const ortho = applyAngleConstraint({ x: 100, y: 12 }, anchor, 90);
  assert.ok(Math.abs(ortho.y) < 1e-6 && ortho.x > 99);

  const polar45 = applyAngleConstraint({ x: 100, y: 82 }, anchor, 45);
  assert.ok(Math.abs(polar45.x - polar45.y) < 1e-6);

  const polar30 = applyAngleConstraint({ x: 100, y: 52 }, anchor, 30);
  const deg = (Math.atan2(polar30.y, polar30.x) * 180) / Math.PI;
  assert.ok(Math.abs(deg - 30) < 1e-6);
});

test('findNearestMidpointHandle and insertPolygonVertexAt insert a new corner on the clicked edge', () => {
  const handle = findNearestMidpointHandle({ x: 52, y: 2 }, square, 10);
  assert.ok(handle);
  assert.equal(handle.edgeIdx, 0);
  assert.deepEqual(handle.pt, { x: 50, y: 0 });

  const updated = insertPolygonVertexAt(square, handle.edgeIdx, { x: 50, y: -15 });
  assert.equal(updated.length, 5);
  assert.deepEqual(updated[1], { x: 50, y: -15 });
  assert.deepEqual(updated[2], { x: 100, y: 0 });
  assert.equal(square.length, 4);
});

test('findSharedVertexMatches couples touching unlocked neighbors and skips locked plots', () => {
  const neighborUnlocked = {
    id: 'p2',
    locked: false,
    pts: [
      { x: 100, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 100 },
      { x: 100, y: 100 },
    ],
  };
  const neighborLocked = {
    id: 'p3',
    locked: true,
    pts: [
      { x: 100, y: 0 },
      { x: 150, y: -50 },
      { x: 100, y: -50 },
    ],
  };
  const plots = [{ id: 'p1', locked: false, pts: square }, neighborUnlocked, neighborLocked];
  const matches = findSharedVertexMatches(plots, 'p1', 1, 2);
  assert.deepEqual(matches, [{ plotId: 'p2', vertexIdx: 0 }]);
});

test('incrementLabelText increments ASCII, slash, zero-padded, and Devanagari numbers', () => {
  assert.equal(incrementLabelText('125/1'), '125/2');
  assert.equal(incrementLabelText('104'), '105');
  assert.equal(incrementLabelText('001'), '002');
  assert.equal(incrementLabelText('१२५/१'), '१२५/२');
  assert.equal(incrementLabelText('रास्ता'), 'रास्ता');
});

test('findOriginalSheetLabels matches Devanagari/leading-zero PDF text labels with sheet offset and vector fallback', () => {
  const sheets = [
    {
      name: '428_Dhawai.pdf',
      offsetX: 10,
      offsetY: 20,
      detectedLabels: [
        { label: '0104', x: 50, y: 60 },
        { label: '१०४/1', x: 90, y: 100 },
      ],
    },
  ];
  const hits = findOriginalSheetLabels(sheets, '104');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].x, 60);
  assert.equal(hits[0].y, 80);
  assert.equal(hits[0].source, 'pdf-text');

  const fb = findOriginalSheetLabels([{ name: 'Blank', detectedLabels: [] }], '1', [{ name: '1', layerName: 'Red', pts: square }]);
  assert.equal(fb.length, 1);
  assert.equal(fb[0].source, 'vector-layer');
  assert.deepEqual({ x: fb[0].x, y: fb[0].y }, { x: 50, y: 50 });
});




