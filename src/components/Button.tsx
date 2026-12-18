import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { Touchable, type TouchableProps } from '@/components/Touchable';
import { useTheme } from '@/theme/ThemeProvider';
import { DISABLED_OPACITY, pressScale } from '@/theme/press';
import { radius, spacing } from '@/theme/themes';

type ButtonKind = 'primary' | 'soft' | 'danger' | 'ghost';
type ButtonSize = 'md' | 'sm';

interface ButtonProps extends Omit<TouchableProps, 'style' | 'children'> {
  label: string;
  kind?: ButtonKind;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Button heights at the normal text size — exported so layouts that sit around a button (e.g. a bar above the keyboard)
 * can be exact. They are minimums (0.14.1, audit I3, §6.5): with large text a label wraps and the button grows.
 */
export const BUTTON_HEIGHT: Record<ButtonSize, number> = { md: 48, sm: 36 };
const HEIGHT = BUTTON_HEIGHT;

export function Button({
  label,
  kind = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const palette: Record<ButtonKind, { bg: string; fg: string }> = {
    primary: { bg: c.primary, fg: c.onPrimary },
    soft: { bg: c.track, fg: c.text },
    danger: { bg: 'transparent', fg: c.danger },
    ghost: { bg: 'transparent', fg: c.textMuted },
  };
  const { bg, fg } = palette[kind];
  const isDisabled = disabled || loading;

  return (
    <Touchable
      // A small button is 36 high; the slop makes its target 44 (0.14.1, audit I4). A caller's own hitSlop wins.
      hitSlop={size === 'sm' ? { top: 4, bottom: 4 } : undefined}
      {...rest}
      disabled={isDisabled}
      accessibilityRole="button"
      // A caller may give a fuller spoken label (e.g. "Restore Coffee" for a "Restore" button).
      accessibilityLabel={rest.accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      style={({ pressed, hovered }) => [
        {
          minHeight: HEIGHT[size],
          paddingVertical: spacing.xs + 2,
          backgroundColor: kind === 'soft' && (pressed || hovered) ? c.border : bg,
          borderRadius: radius.pill,
          paddingHorizontal: size === 'md' ? spacing.xl : spacing.lg,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: isDisabled ? DISABLED_OPACITY : 1,
          ...pressScale(pressed, 'button'),
        },
        kind === 'primary' && !isDisabled && { boxShadow: `0px 6px 14px ${c.shadow}` },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {icon ? <Icon name={icon} size={size === 'md' ? 18 : 16} color={fg} /> : null}
          <AppText variant={size === 'md' ? 'heading' : 'label'} style={{ color: fg, textAlign: 'center', flexShrink: 1 }}>
            {label}
          </AppText>
        </View>
      )}
    </Touchable>
  );
}
