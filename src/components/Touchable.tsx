import { useState, type ReactNode, type Ref } from 'react';
/* eslint-disable no-restricted-imports -- this is the one sanctioned wrapper around Pressable */
import {
  Platform,
  Pressable,
  type GestureResponderEvent,
  type HostInstance,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
/* eslint-enable no-restricted-imports */

interface PressState {
  pressed: boolean;
  /** A mouse is over it. Web only (0.14.6, audit T8): always false on a phone, where the browser's touch "hover" is ignored. */
  hovered: boolean;
}

export interface TouchableProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
  children?: ReactNode | ((state: PressState) => ReactNode);
  ref?: Ref<HostInstance>;
}

const WEB = Platform.OS === 'web';

/**
 * Drop-in replacement for `Pressable` that supports `style={({ pressed, hovered }) => ...}` and
 * render-function children.
 *
 * Why it exists: NativeWind's JSX interop wraps every core `Pressable` and only understands
 * style *objects* — a style callback is silently discarded, so the component renders with no
 * styles at all. We track `pressed` (and, on the web, `hovered`) ourselves and hand Pressable plain values instead.
 * ESLint blocks importing `Pressable` directly so this can't regress.
 */
export function Touchable({ style, children, onPressIn, onPressOut, onHoverIn, onHoverOut, ref, ...rest }: TouchableProps) {
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const state = { pressed, hovered };

  return (
    <Pressable
      ref={ref}
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      {...(WEB
        ? {
            onHoverIn: (e: Parameters<NonNullable<PressableProps['onHoverIn']>>[0]) => {
              setHovered(true);
              onHoverIn?.(e);
            },
            onHoverOut: (e: Parameters<NonNullable<PressableProps['onHoverOut']>>[0]) => {
              setHovered(false);
              onHoverOut?.(e);
            },
          }
        : { onHoverIn, onHoverOut })}
      style={typeof style === 'function' ? style(state) : style}
    >
      {typeof children === 'function' ? children(state) : children}
    </Pressable>
  );
}
