/**
 * The arithmetic behind dragging rows and tiles into a new order (0.10.0: wallets, categories). Pure, and marked as
 * worklets so the drag can run it on the UI thread; the Node tests run it as plain functions.
 */

/** `order` with the item at `from` taken out and put back at `to` (both clamped); the same array when nothing moves. */
export function moveItem<T>(order: readonly T[], from: number, to: number): readonly T[] {
  'worklet';
  const last = order.length - 1;
  const target = Math.min(Math.max(to, 0), last);
  if (from < 0 || from > last || from === target) return order;
  const next = order.slice();
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

/** Where a tile sits in a grid of `columns`: its left and top edge, for cells `cellWidth` × `cellHeight` apart by `gap`. */
export function gridCell(index: number, columns: number, cellWidth: number, cellHeight: number, gap: number): { x: number; y: number } {
  'worklet';
  return { x: (index % columns) * (cellWidth + gap), y: Math.floor(index / columns) * (cellHeight + gap) };
}

/**
 * The slot a dragged tile is over: the cell nearest its top-left corner at (`x`, `y`), never past the last of `count`
 * tiles.
 */
export function gridIndexAt(x: number, y: number, columns: number, cellWidth: number, cellHeight: number, gap: number, count: number): number {
  'worklet';
  const column = Math.min(Math.max(Math.round(x / (cellWidth + gap)), 0), columns - 1);
  const row = Math.max(Math.round(y / (cellHeight + gap)), 0);
  return Math.min(row * columns + column, count - 1);
}
