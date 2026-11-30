import { useEffect, useState, type ComponentProps } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { useAmounts } from '@/hooks/useAmounts';
import { fitFontSize } from '@/utils/fitText';
import { formatMoney, maskMoney, type Currency } from '@/utils/money';

import { AppText, variantFontSize } from './AppText';

const LIFT = 4;
const EASE = { duration: 240, easing: Easing.inOut(Easing.cubic) };

/**
 * 0 = hidden, 1 = shown, animated between. Starts at the current state (nothing moves when a
 * screen opens) and eases when the eye flips. Reduce-motion jumps straight to the end.
 */
export function useRevealProgress(): SharedValue<number> {
  const { visible } = useAmounts();
  const progress = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    progress.set(withTiming(visible ? 1 : 0, EASE));
  }, [visible, progress]);
  return progress;
}

type Format = (amount: number, currency: Currency) => string;
type Props = Omit<ComponentProps<typeof AppText>, 'children'> & {
  /** Builds the text from a formatter, once with real digits and once with stars. */
  children: (format: Format) => string;
  /** Which edge the text hugs (right for a value at the end of a row). */
  align?: 'left' | 'right';
};

/**
 * An amount that follows the eye. Both versions — digits and stars — stay mounted on top of each
 * other and cross-fade (with a 4 px drift), so nothing is re-created or re-measured mid-change:
 * no flicker, no jump in size.
 */
export function AmountText({ children, align = 'left', style, variant = 'body', ...rest }: Props) {
  const progress = useRevealProgress();
  // On the web `adjustsFontSizeToFit` does nothing and a long amount was cut off with "…" (0.7.3): the size is
  // picked from the column's width instead. The phone's own fitting still works, so it is left alone there.
  const [box, setBox] = useState(0);
  const fit = Platform.OS === 'web' && rest.adjustsFontSizeToFit === true;
  const shownStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * LIFT }],
  }));
  const hiddenStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
    transform: [{ translateY: -progress.get() * LIFT }],
  }));
  const digits = children(formatMoney);
  const base = StyleSheet.flatten(style)?.fontSize ?? variantFontSize(variant);
  const fitStyle = fit && box > 0 ? { fontSize: fitFontSize(digits, box, base) } : null;
  const textStyle = [style, fitStyle, align === 'right' ? { textAlign: 'right' as const } : null];
  return (
    <View onLayout={fit ? (e) => setBox(e.nativeEvent.layout.width) : undefined}>
      {/* The digits sit in the layout and size the box; the stars lie on top of them. */}
      <Animated.View style={shownStyle}>
        <AppText {...rest} variant={variant} style={textStyle}>
          {digits}
        </AppText>
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={[{ position: 'absolute', top: 0, left: 0, right: 0 }, hiddenStyle]}
      >
        <AppText {...rest} variant={variant} style={textStyle}>
          {children(maskMoney)}
        </AppText>
      </Animated.View>
    </View>
  );
}
