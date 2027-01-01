import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeSavedSheetMeta,
  buildSavedSheetIdentityKey,
  findDuplicateSavedSheet,
  computeBlobFingerprint,
  isQuotaError,
  mapIdbError,
  serializeProject,
} from '../src/storage.js';

test('normalizeSavedSheetMeta cleans district, subdivision, circle/anchal, mauza, and sheetNo', () => {
  const m = normalizeSavedSheetMeta({
    fileName: '428_Dhawai.pdf',
    district: '  Gaya ',
    subdivision: ' Sherghati ',
    anchal: ' Mohanpur ',
    mauza: ' 428_Dhawai ',
    sheetNo: ' 01 ',
    thanaNo: '428',
  });
  assert.equal(m.name, '428_Dhawai.pdf');
  assert.equal(m.district, 'Gaya');
  assert.equal(m.subdivision, 'Sherghati');
  assert.equal(m.circle, 'Mohanpur');
  assert.equal(m.mauza, '428_Dhawai');
  assert.equal(m.sheetNo, '01');
  assert.equal(m.thanaNo, '428');
});

test('buildSavedSheetIdentityKey creates stable key and ignores incomplete metadata', () => {
  const k1 = buildSavedSheetIdentityKey({
    district: 'Gaya',
    subdivision: 'Sherghati',
    circle: 'Mohanpur',
    mauza: '428 Dhawai',
    sheetNo: '1',
  });
  const k2 = buildSavedSheetIdentityKey({
    district: ' gaya ',
    subdivision: 'SHERGHATI',
    anchal: 'mohanpur',
    mauza: '428   dhawai',
    sheetNo: '1',
  });
  assert.equal(k1, k2);
  assert.equal(buildSavedSheetIdentityKey({ name: 'Blank sheet' }), '');
});

test('findDuplicateSavedSheet detects duplicate by fingerprint first and then identity key', () => {
  const existing = [
    { id: 's1', name: 'Dhawai Sheet 1', fingerprint: 'sha256:abc', identityKey: 'gaya|sherghati|mohanpur|dhawai|1' },
    { id: 's2', name: 'Rampur Sheet 2', fingerprint: 'sha256:def', identityKey: 'gaya||bodhgaya|rampur|2' },
  ];
  assert.equal(findDuplicateSavedSheet(existing, { fingerprint: 'sha256:abc' })?.id, 's1');
  assert.equal(findDuplicateSavedSheet(existing, { fingerprint: 'sha256:xyz', identityKey: 'gaya||bodhgaya|rampur|2' })?.id, 's2');
  assert.equal(findDuplicateSavedSheet(existing, { fingerprint: 'sha256:abc', excludeId: 's1' }), null);
  assert.equal(findDuplicateSavedSheet(existing, { fingerprint: 'sha256:new', identityKey: 'patna||danapur|xyz|9' }), null);
});

test('computeBlobFingerprint returns identical deterministic hash for identical bytes', async () => {
  const a = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 10, 1, 2, 3]);
  const b = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 10, 1, 2, 3]);
  const c = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 10, 9, 8, 7]);
  const ha = await computeBlobFingerprint(a, 'a.pdf');
  const hb = await computeBlobFingerprint(b, 'b.pdf');
  const hc = await computeBlobFingerprint(c, 'c.pdf');
  assert.ok(ha.length > 8);
  assert.equal(ha, hb);
  assert.notEqual(ha, hc);
});

test('mapIdbError classifies quota exhaustion and storage permission failures cleanly', () => {
  assert.equal(isQuotaError({ name: 'QuotaExceededError' }), true);
  assert.equal(mapIdbError({ name: 'QuotaExceededError' }).errorCode, 'quota');
  assert.equal(isQuotaError({ name: 'Error', message: 'Storage initialization failed' }), false);
  assert.equal(isQuotaError({ name: 'Error', message: 'The storage quota has been exceeded' }), true);
  assert.equal(mapIdbError({ name: 'SecurityError', message: 'Access denied' }).errorCode, 'permission');
  assert.equal(mapIdbError({ name: 'Error', message: 'Disk glitch' }).errorCode, 'unknown');
});

test('serializeProject continues preserving existing project backup format intact', () => {
  const snap = serializeProject({
    projectId: 'p-1',
    projectName: 'Backup Test',
    scaleDenom: 3960,
    plots: [{ id: 'pl-1', name: '101', pts: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] }],
    sheets: [{ id: 'sh-1', name: '428_Dhawai.pdf', kind: 'vector-pdf', fileId: 'file-1', width: 1000, height: 1000, layers: [] }],
  }, { full: true });
  assert.equal(snap.version, 3);
  assert.equal(snap.sheets[0].fileId, 'file-1');
  assert.equal(snap.plots.length, 1);
});
