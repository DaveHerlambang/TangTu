import type { ReactNode } from 'react';
import { ActivityIndicator, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { DISABLED_OPACITY, pressScale } from '@/theme/press';
import { useTheme } from '@/theme/ThemeProvider';

export type IconButtonSize = 'md' | 'lg';
export type IconButtonTone = 'soft' | 'outline' | 'primary';

interface IconButtonProps {
  /** Left out when `children` draw the whole face (the eye's cross-fading icons). */
  icon?: IconName;
  /** Spoken name; an icon button has no visible text, so it is required. */
  label: string;
  onPress: () => void;
  /** `md` 36 round with a slop to a 44 target (headers, rows, sheets); `lg` 44 round (steppers, bottom bars). */
  size?: IconButtonSize;
  /** `soft` a `track` fill (most); `outline` a `surface` fill with a border (the Home header); `primary` filled. */
  tone?: IconButtonTone;
  /** Icon colour; defaults to the tone's. */
  color?: string;
  disabled?: boolean;
  /** Shows a spinner in place of the icon and stays pressable-off. */
  busy?: boolean;
  /** Drawn over the icon: a badge dot, or the whole face when `icon` is left out. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Diameters; a `md` button's slop makes its target 44 like a `lg` one (spec §6.5). */
export const ICON_BUTTON_SIZE: Record<IconButtonSize, number> = { md: 36, lg: 44 };
const ICON_SIZE: Record<IconButtonSize, number> = { md: 18, lg: 20 };

/**
 * The one round icon button (0.14.2, audit T1): it replaced six hand-made sizes (32, 34, 36, 40, 44, 48) and three
 * ways of showing a press. Pressed = the fill one step darker (`track` → `border`, `surface` → `track`); `primary`
 * shrinks a little, as it has no darker step (`theme/press.ts`).
 */
export function IconButton({ icon, label, onPress, size = 'md', tone = 'soft', color, disabled, busy, children, style }: IconButtonProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const d = ICON_BUTTON_SIZE[size];
  const off = !!disabled || !!busy;
  const fg = color ?? (tone === 'primary' ? c.onPrimary : c.text);
  const slop = (44 - d) / 2;

  return (
    <Touchable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: !!busy }}
      hitSlop={slop > 0 ? slop : undefined}
      style={({ pressed, hovered }) => [
        {
          width: d,
          height: d,
          borderRadius: d / 2,
          alignItems: 'center',
          justifyContent: 'center',
          // The disabled look is for a button that can't act; a busy one keeps its colour around the spinner.
          opacity: disabled ? DISABLED_OPACITY : 1,
        },
        // `primary` has no darker step, so it shrinks like a Button does.
        tone === 'primary' && pressScale(pressed, 'button'),
        tone === 'soft' && { backgroundColor: pressed || hovered ? c.border : c.track },
        tone === 'outline' && { backgroundColor: pressed || hovered ? c.track : c.surface, borderWidth: 1, borderColor: c.border },
        tone === 'primary' && { backgroundColor: c.primary },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={c.textMuted} /> : icon ? <Icon name={icon} size={ICON_SIZE[size]} color={fg} /> : null}
      {busy ? null : children}
    </Touchable>
  );
}
