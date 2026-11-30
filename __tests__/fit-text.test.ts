// Fitting a one-line amount into its column on the web (0.7.3).
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { FIT_MIN_SIZE, fitFontSize } from '@/utils/fitText';

describe('fitFontSize', () => {
  test('a short text keeps its size; an unknown width changes nothing', () => {
    assert.equal(fitFontSize('Rp 5.847.990', 150, 19), 19);
    assert.equal(fitFontSize('Rp 5.847.990', 0, 19), 19);
  });

  test('a long text steps down until it fits (the Home column: 137 px, 19 px base)', () => {
    assert.equal(fitFontSize('Rp 131.956.789', 137, 19), 16, '14 characters');
    assert.equal(fitFontSize('Rp 200.005.897.990', 137, 19), 12, '18 characters');
  });

  test('never below the readable minimum; past it the text is cut off instead', () => {
    assert.equal(fitFontSize('Rp 6.666.863.266.000', 60, 13), FIT_MIN_SIZE);
    assert.ok(fitFontSize('Rp 1', 1, 40) >= FIT_MIN_SIZE);
  });

  test('a wider column never gives a smaller size, and more characters never a bigger one', () => {
    const text = 'Rp 200.005.897.990';
    let last = 0;
    for (let width = 60; width <= 400; width += 10) {
      const size = fitFontSize(text, width, 26);
      assert.ok(size >= last, `${width}px`);
      last = size;
    }
    let size = 26;
    for (let n = 1; n <= 18; n++) {
      const next = fitFontSize('R'.repeat(n), 150, 26);
      assert.ok(next <= size, `${n} characters`);
      size = next;
    }
  });
});
