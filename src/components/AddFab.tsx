import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { StyleSheet, type ViewStyle } from 'react-native';

import { Icon } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';

interface AddFabProps {
  label: string;
  onPress: () => void;
  /** From `useHideOnScroll().style`: the button slides away while the list scrolls down. */
  style?: AnimatedStyle<ViewStyle>;
}

/** Room a list leaves under its last row so the button never covers it (56 high, `lg` from the bottom, and a gap). */
export const FAB_CLEARANCE = 56 + spacing.lg + spacing.xl;

/**
 * The one "add" button of the list screens (0.14.1, audit I10): a round 56 button at the bottom right, shared by
 * Home, Patungan and Tagihan. Put it as the last child of the screen's root view, over the list.
 */
export function AddFab({ label, onPress, style }: AddFabProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <Animated.View style={[styles.slot, style]}>
      <Touchable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [styles.fab, { backgroundColor: c.primary, boxShadow: `0px 8px 18px ${c.shadow}`, ...pressScale(pressed, 'button') }]}
      >
        <Icon name="add" size={28} color={c.onPrimary} />
      </Touchable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', right: spacing.lg, bottom: spacing.lg },
  fab: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
