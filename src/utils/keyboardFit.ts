// The web app's answer to an open on-screen keyboard (0.10.2, docs/SPEC.md §13.9): how tall the page should be so it
// ends where the keyboard (and the toolbar the browser puts on top of it) begins. Pure, so it is tested in plain Node;
// `src/platform/keyboardViewport.web.ts` feeds it the browser's numbers.

/** Smaller gaps between the page and what is visible are browser toolbars coming and going, not a keyboard. */
export const KEYBOARD_MIN_HEIGHT = 120;

/**
 * The height (px) to give the page while a keyboard covers its bottom, or `null` to leave the page as it is.
 * `layoutHeight` is the page's height (`window.innerHeight`), `visibleHeight` the part of it on screen
 * (`visualViewport.height`), `scale` the pinch zoom (`visualViewport.scale`): while zoomed in, the visible part is
 * smaller because of the zoom, not a keyboard, so nothing changes.
 */
export function keyboardFitHeight(layoutHeight: number, visibleHeight: number, scale: number): number | null {
  if (!(layoutHeight > 0) || !(visibleHeight > 0)) return null;
  if (Math.abs(scale - 1) > 0.01) return null;
  if (layoutHeight - visibleHeight < KEYBOARD_MIN_HEIGHT) return null;
  return Math.round(visibleHeight);
}

/** Air kept between a focused field and the edge of the visible part (px). */
export const FIELD_MARGIN = 16;

/**
 * How far (px) a screen's scroll area must scroll so the focused field is fully inside the visible part: positive =
 * the content moves up (the field is under the keyboard), negative = down (the field is above the top). 0 when it is
 * already inside. `field` is the field's rect and `visible` the band of the page still on screen, both in the same
 * coordinates (`getBoundingClientRect` and `visualViewport.offsetTop` / `.height`). A field taller than the band lines
 * up with its top.
 */
export function fieldScrollDelta(field: { top: number; bottom: number }, visible: { top: number; height: number }, margin = FIELD_MARGIN): number {
  const top = visible.top + margin;
  const bottom = visible.top + visible.height - margin;
  if (!(bottom > top) || !Number.isFinite(field.top) || !Number.isFinite(field.bottom)) return 0;
  if (field.bottom - field.top > bottom - top) return field.top - top;
  if (field.bottom > bottom) return field.bottom - bottom;
  if (field.top < top) return field.top - top;
  return 0;
}

/**
 * How much of the bottom of the layout viewport the keyboard (and its toolbar) covers, in px, or 0 without a keyboard
 * (the same rules as `keyboardFitHeight`). Fixed layers (a bottom sheet) stay anchored to the layout viewport in iOS
 * Safari, so they lift by this much.
 */
export function keyboardInset(layoutHeight: number, visibleHeight: number, offsetTop: number, scale: number): number {
  if (keyboardFitHeight(layoutHeight, visibleHeight, scale) === null) return 0;
  return Math.max(0, Math.round(layoutHeight - offsetTop - visibleHeight));
}
