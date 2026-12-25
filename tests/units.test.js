import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SQFT_PER_DECIMAL,
  SQFT_PER_ACRE,
  lengthToFeet,
  feetToLength,
  areaToSqFt,
  sqFtToArea,
  formatCompoundBKD,
  formatFeetInches,
  heronArea,
  calculateShape,
} from '../src/units.js';

const defaultCfg = {
  sqftPerKatha: 1901.25,
  dhurPerKatha: 20,
  kathaPerBigha: 20,
  ftPerLattha: 5.5,
  laggiHath: 6.5,
};

test('length conversions round-trip accurately', () => {
  assert.ok(Math.abs(lengthToFeet(100, 'kadi', defaultCfg) - 66) < 1e-6);
  assert.equal(lengthToFeet(1, 'zarib', defaultCfg), 66);
  assert.equal(lengthToFeet(2, 'lattha', defaultCfg), 11);
  assert.ok(Math.abs(feetToLength(lengthToFeet(12.5, 'm', defaultCfg), 'm', defaultCfg) - 12.5) < 1e-6);
  assert.equal(lengthToFeet(1, 'lattha', { ftPerLattha: 8.25 }), 8.25);
});

test('area conversions preserve Indian land unit identities', () => {
  assert.equal(areaToSqFt(1, 'decimal', defaultCfg), SQFT_PER_DECIMAL);
  assert.equal(areaToSqFt(100, 'decimal', defaultCfg), SQFT_PER_ACRE);
  assert.ok(Math.abs(sqFtToArea(SQFT_PER_ACRE, 'decimal', defaultCfg) - 100) < 1e-6);
  assert.ok(Math.abs(sqFtToArea(1901.25, 'katha', defaultCfg) - 1) < 1e-6);
  assert.ok(Math.abs(sqFtToArea(1901.25 * 20, 'bigha', defaultCfg) - 1) < 1e-6);
  assert.ok(Math.abs(sqFtToArea(1901.25 / 20, 'dhur', defaultCfg) - 1) < 1e-6);
  assert.ok(Math.abs(areaToSqFt(1000, 'sqkadi', defaultCfg) - SQFT_PER_DECIMAL) < 1e-6);
});

test('formatCompoundBKD breaks area into bigha, katha, and dhur', () => {
  const sqft = 1901.25 * 21 + (1901.25 / 20) * 5;
  const res = formatCompoundBKD(sqft, defaultCfg);
  assert.equal(res.bkd, '1 · 1 · 5.00');
  assert.equal(res.kd, '21 · 5.00');
});

test('formatFeetInches rounds 12 inches cleanly to the next foot', () => {
  assert.equal(formatFeetInches(9.75), '9 ft 9 in');
  assert.equal(formatFeetInches(9.99), '10 ft 0 in');
});

test('heronArea and calculateShape compute exact plot areas', () => {
  assert.equal(heronArea(3, 4, 5), 6);
  assert.equal(heronArea(1, 2, 10), 0);

  const rect = calculateShape('rect', { l: '40', w: '30' }, 'ft', defaultCfg);
  assert.equal(rect.areaSqFt, 1200);
  assert.equal(rect.ptsFt.length, 4);

  const sq = calculateShape('square', { a: '10' }, 'gaj', defaultCfg);
  assert.equal(sq.areaSqFt, 900);

  const quad = calculateShape('quad_diag', { n: '30', e: '40', s: '30', w: '40', d: '50' }, 'ft', defaultCfg);
  assert.ok(Math.abs(quad.areaSqFt - 1200) < 1e-6);
  assert.equal(quad.ptsFt.length, 4);

  const trap = calculateShape('trap_h', { p1: '20', p2: '40', h: '10' }, 'ft', defaultCfg);
  assert.equal(trap.areaSqFt, 300);

  const tri = calculateShape('tri_bh', { b: '10', h: '8' }, 'ft', defaultCfg);
  assert.equal(tri.areaSqFt, 40);
});
