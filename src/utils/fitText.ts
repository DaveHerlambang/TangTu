/**
 * Fitting a one-line text into a width (0.7.3). React Native's `adjustsFontSizeToFit` does nothing on the web, where
 * a long amount was cut off with "…" ("Rp 200.005.89…" on Home). Pure, so the Node tests can run it.
 */

/** Share of the full size each step draws at, largest first. */
export const FIT_STEPS = [1, 0.85, 0.72, 0.62] as const;

/** Never smaller than this (px): below it the text is no longer readable and is cut off instead. */
export const FIT_MIN_SIZE = 11;

/** About how wide a character is in Nunito ExtraBold/Bold (digits, dots and the space), in ems. A little long on purpose. */
const EM_PER_CHAR = 0.57;

/** The largest step of `base` whose estimated width fits in `available` px (`base` when `available` is unknown). */
export function fitFontSize(text: string, available: number, base: number): number {
  if (available <= 0) return base;
  const sizes = FIT_STEPS.map((step) => Math.max(FIT_MIN_SIZE, Math.round(base * step)));
  return sizes.find((size) => size * EM_PER_CHAR * text.length <= available) ?? sizes[sizes.length - 1];
}
