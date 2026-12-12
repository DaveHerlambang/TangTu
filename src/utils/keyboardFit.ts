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
