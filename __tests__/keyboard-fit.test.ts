// The web app above the on-screen keyboard (0.10.2, docs/SPEC.md §13.9): when the page is resized to what is visible.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { KEYBOARD_MIN_HEIGHT, fieldScrollDelta, keyboardFitHeight, keyboardInset } from '@/utils/keyboardFit';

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

describe('fieldScrollDelta (a focused field in a scrolling screen, 0.11.1)', () => {
  const visible = { top: 0, height: 420 };
  test('a field already inside the visible part stays', () => {
    assert.equal(fieldScrollDelta({ top: 100, bottom: 148 }, visible), 0);
    assert.equal(fieldScrollDelta({ top: 16, bottom: 404 }, visible), 0);
  });
  test('a field under the keyboard scrolls up until it clears the edge, with air', () => {
    // Bottom at 600 in a visible part that ends at 420: 600 - (420 - 16) = 196 px.
    assert.equal(fieldScrollDelta({ top: 552, bottom: 600 }, visible), 196);
  });
  test('a field above the top scrolls down', () => {
    assert.equal(fieldScrollDelta({ top: -30, bottom: 18 }, visible), -46);
  });
  test('the visible part may start lower than the page top (Safari panned)', () => {
    // The visible band is 200 to 620; with the air, 216 to 604.
    assert.equal(fieldScrollDelta({ top: 500, bottom: 548 }, { top: 200, height: 420 }), 0);
    assert.equal(fieldScrollDelta({ top: 590, bottom: 638 }, { top: 200, height: 420 }), 34);
  });
  test('a field taller than the visible part lines up with its top; nonsense changes nothing', () => {
    assert.equal(fieldScrollDelta({ top: 300, bottom: 800 }, visible), 284);
    assert.equal(fieldScrollDelta({ top: 10, bottom: 20 }, { top: 0, height: 20 }), 0);
    assert.equal(fieldScrollDelta({ top: Number.NaN, bottom: 20 }, visible), 0);
  });
});

describe('keyboardInset (fixed layers lift above the keyboard)', () => {
  test('the covered part of the page, or 0 without a keyboard or while zoomed', () => {
    assert.equal(keyboardInset(844, 420, 0, 1), 424);
    assert.equal(keyboardInset(844, 420, 30, 1), 394);
    assert.equal(keyboardInset(844, 844, 0, 1), 0);
    assert.equal(keyboardInset(844, 420, 0, 2), 0);
  });
});
