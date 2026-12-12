// The web app above the on-screen keyboard (0.10.2, docs/SPEC.md §13.9): when the page is resized to what is visible.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { KEYBOARD_MIN_HEIGHT, keyboardFitHeight } from '@/utils/keyboardFit';

describe('keyboardFitHeight', () => {
  test('with a keyboard open, the page ends where the keyboard and its toolbar begin', () => {
    // An iPhone in portrait: 844 px of page, 420 px still visible above the keyboard and its toolbar.
    assert.equal(keyboardFitHeight(844, 420, 1), 420);
    assert.equal(keyboardFitHeight(844, 420.6, 1), 421);
  });
  test('without a keyboard, the page stays as it is', () => {
    assert.equal(keyboardFitHeight(844, 844, 1), null);
    // Safari's toolbars coming and going are smaller than a keyboard.
    assert.equal(keyboardFitHeight(844, 844 - (KEYBOARD_MIN_HEIGHT - 1), 1), null);
    assert.equal(keyboardFitHeight(844, 844 - KEYBOARD_MIN_HEIGHT, 1), 844 - KEYBOARD_MIN_HEIGHT);
  });
  test('while pinch-zoomed, the smaller visible part is the zoom, not a keyboard', () => {
    assert.equal(keyboardFitHeight(844, 422, 2), null);
    assert.equal(keyboardFitHeight(844, 420, 1.005), 420);
  });
  test('nonsense numbers leave the page alone', () => {
    assert.equal(keyboardFitHeight(0, 0, 1), null);
    assert.equal(keyboardFitHeight(844, 0, 1), null);
    assert.equal(keyboardFitHeight(Number.NaN, 420, 1), null);
  });
});
