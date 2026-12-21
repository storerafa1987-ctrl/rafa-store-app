import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGridSpacing,
  computeLatticeDimensions,
  computeLensCellPose,
  damp,
  easeInOutCubic,
  mod,
} from './lensMath';

test('mod handles negative lattice indices cleanly', () => {
  assert.equal(mod(-1, 5), 4);
  assert.equal(mod(-6, 5), 4);
  assert.equal(mod(7, 5), 2);
});

test('computeLatticeDimensions creates near-square period', () => {
  const dims = computeLatticeDimensions(15);
  assert.ok(dims.cols >= 4);
  assert.ok(dims.cols * dims.rows >= 15);
});

test('computeLensCellPose keeps center cell at full opacity and skips outside rim', () => {
  const center = computeLensCellPose(0, 0, 300, -10);
  assert.equal(center.visible, true);
  assert.equal(center.opacity, 1);
  assert.ok(center.width > 50);

  const far = computeLensCellPose(10, 10, 300, -10);
  assert.equal(far.visible, false);
});

test('damp converges monotonically toward target and easeInOutCubic bounds 0..1', () => {
  const next = damp(0, 1, 0.3, 0.016);
  assert.ok(next > 0 && next < 1);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeInOutCubic(0.5), 0.5);
});

test('computeGridSpacing scales across phone, tablet, and desktop', () => {
  const mobile = computeGridSpacing(390, 844);
  const desktop = computeGridSpacing(1440, 900);
  assert.ok(desktop.sp > mobile.sp);
});
