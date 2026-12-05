// Reordering (0.10.0, docs/SPEC.md §4): the arithmetic the wallet list and the category grid drag with.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { gridCell, gridIndexAt, moveItem } from '@/utils/reorder';

describe('moveItem', () => {
  test('takes an item out and puts it back at the new place', () => {
    assert.deepEqual(moveItem(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);
    assert.deepEqual(moveItem(['a', 'b', 'c', 'd'], 3, 1), ['a', 'd', 'b', 'c']);
  });
  test('clamps the target to the list, and returns the same list when nothing moves', () => {
    const list = ['a', 'b', 'c'];
    assert.deepEqual(moveItem(list, 0, 9), ['b', 'c', 'a']);
    assert.deepEqual(moveItem(list, 2, -4), ['c', 'a', 'b']);
    assert.equal(moveItem(list, 1, 1), list);
    assert.equal(moveItem(list, 0, -1), list);
    assert.equal(moveItem(list, 5, 0), list);
  });
});

describe('the category grid', () => {
  // Four columns of 80 × 88 cells, 8 apart (what the reorder grid uses on a 350 px wide card).
  const at = (x: number, y: number, count = 10) => gridIndexAt(x, y, 4, 80, 88, 8, count);
  test('a tile sits in reading order, left to right, then down', () => {
    assert.deepEqual(gridCell(0, 4, 80, 88, 8), { x: 0, y: 0 });
    assert.deepEqual(gridCell(3, 4, 80, 88, 8), { x: 264, y: 0 });
    assert.deepEqual(gridCell(5, 4, 80, 88, 8), { x: 88, y: 96 });
  });
  test('a dragged tile lands in the cell nearest its corner', () => {
    assert.equal(at(0, 0), 0);
    assert.equal(at(130, 10), 1);
    assert.equal(at(140, 10), 2);
    assert.equal(at(90, 100), 5);
  });
  test('never outside the grid, never past the last tile', () => {
    assert.equal(at(-200, -50), 0);
    assert.equal(at(900, 0), 3);
    assert.equal(at(264, 192), 9);
    assert.equal(at(264, 900), 9);
    assert.equal(at(0, 900, 3), 2);
  });
});
