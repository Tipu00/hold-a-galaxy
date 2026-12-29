import test from 'node:test';
import assert from 'node:assert/strict';
import { Steady, classify } from '../src/gestures.js';

// Builds a simple upright hand. Each finger is either straight or curled.
function hand([index, middle, ring, little], pinch = false) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.9 }));
  [index, middle, ring, little].forEach((straight, f) => {
    const x = 0.42 + f * 0.05, base = 5 + f * 4;
    lm[base] = { x, y: 0.65 };
    lm[base + 1] = { x, y: 0.55 };
    lm[base + 2] = { x, y: straight ? 0.47 : 0.62 };
    lm[base + 3] = { x, y: straight ? 0.4 : 0.7 };
  });
  lm[4] = pinch ? { x: lm[8].x + 0.01, y: lm[8].y } : { x: 0.25, y: 0.65 };
  return lm;
}

test('open palm', () => assert.equal(classify(hand([1, 1, 1, 1])), 'open'));
test('fist grabs', () => assert.equal(classify(hand([0, 0, 0, 0])), 'grab'));
test('pinch grabs', () => assert.equal(classify(hand([1, 1, 1, 1], true)), 'grab'));
test('peace sign', () => assert.equal(classify(hand([1, 1, 0, 0])), 'peace'));
test('pointing does nothing', () => assert.equal(classify(hand([1, 0, 0, 0])), 'none'));
test('one stray frame is ignored', () => {
  const s = new Steady(3);
  s.push('open'); s.push('open');
  assert.equal(s.push('open'), 'open');
  assert.equal(s.push('grab'), 'open');
  assert.equal(s.push('open'), 'open');
  s.push('grab'); s.push('grab');
  assert.equal(s.push('grab'), 'grab');
});
