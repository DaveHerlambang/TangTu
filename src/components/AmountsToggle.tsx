import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useAmounts } from '@/hooks/useAmounts';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { hapticTick } from '@/utils/haptics';

import { useRevealProgress } from './AmountText';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

const layer = { position: 'absolute', top: 0, left: 0 } as const;
const SIZE = 20;

/**
 * The eye: shows or hides the Home summary amounts. The icon shows the current state. A round 44 `IconButton`
 * (0.14.2, audit T1), the same height as the wallet pill and "Details" beside it, in `primaryText` like "Details".
 */
export function AmountsToggle() {
  const { theme } = useTheme();
  const { visible, toggle } = useAmounts();
  const { t } = useT();
  const progress = useRevealProgress();
  // Both icons stay mounted and cross-fade with a slight scale, in step with the amounts.
  const openStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: 0.7 + 0.3 * progress.get() }],
  }));
  const closedStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
    transform: [{ scale: 1 - 0.3 * progress.get() }],
  }));
  const color = theme.colors.primaryText;
  return (
    <IconButton
      size="lg"
      label={visible ? t('amounts.hide') : t('amounts.show')}
      onPress={() => {
        hapticTick();
        toggle();
      }}
    >
      <View style={{ width: SIZE, height: SIZE }}>
        <Animated.View style={[layer, closedStyle]}>
          <Icon name="eye-off-outline" size={SIZE} color={color} />
        </Animated.View>
        <Animated.View style={[layer, openStyle]}>
          <Icon name="eye-outline" size={SIZE} color={color} />
        </Animated.View>
      </View>
    </IconButton>
  );
}
