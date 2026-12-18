/**
 * How a touchable shows it is being pressed (0.14.3, audit T2). Before this there were five ways: dimming at 0.5,
 * 0.6, 0.7, 0.8 and 0.85 (which looks like "disabled"), shrinking at 0.92 to 0.985, and a darker fill.
 *
 * The rule: **a press never dims**. A thing that has a fill (a pill, a chip, a cell, a sheet row) turns that fill one
 * step darker (`track` → `border`, `surface`/transparent → `track`); everything else shrinks a little. Dimming is
 * for "disabled" only, and is the same 0.4 everywhere.
 */
export const PRESS_SCALE = {
  /** A card, a list row, a chart column: big, so a small change reads. */
  card: 0.985,
  /** A button, a chip, a swatch, the round "+": small and solid. */
  button: 0.97,
  /** Text or an icon with no fill: a link, a header caption. */
  link: 0.96,
} as const;

export type PressKind = keyof typeof PRESS_SCALE;

/** `style={({ pressed }) => [base, pressScale(pressed, 'card')]}` */
export const pressScale = (pressed: boolean, kind: PressKind = 'card') => ({
  transform: [{ scale: pressed ? PRESS_SCALE[kind] : 1 }],
});

/** The one dimming for something that can't be used right now. */
export const DISABLED_OPACITY = 0.4;
