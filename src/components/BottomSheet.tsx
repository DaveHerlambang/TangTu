import { useEffect, type ReactNode } from 'react';
import { Modal, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardAvoidingView, KeyboardProvider } from 'react-native-keyboard-controller';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Touchable } from '@/components/Touchable';
import { useWideLayout } from '@/hooks/useWideLayout';
import { useKeyboardInset } from '@/platform/keyboardViewport';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { SCRIM, radius, spacing } from '@/theme/themes';

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Fires once the slide-in has finished — the safe moment to focus an input. */
  onOpened?: () => void;
  children: ReactNode;
}

const SLIDE = { duration: 260, easing: Easing.out(Easing.cubic) };
/** Dragged down this far (or flicked down), the sheet closes. */
const DRAG_CLOSE = 80;

/**
 * Themed modal sheet that slides up from the bottom; tap the scrim, press back or drag the handle down to close (the
 * handle drags since 0.14.1, audit I8: it promised a drag that didn't exist).
 *
 * The slide is a plain shared-value transform, not a Reanimated layout animation: a layout
 * animation gets interrupted when the keyboard opens mid-slide (KeyboardAvoidingView re-lays
 * out the sheet) and can freeze off-screen — the "keyboard but no sheet" bug. Inputs inside
 * should focus from `onOpened` rather than `autoFocus` for the same reason.
 */
export function BottomSheet({ visible, onClose, onOpened, children }: BottomSheetProps) {
  const { t } = useT();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // A wide web window (0.6.2): a dialog in the middle, 440 wide, that rises a little — a sheet the width of a
  // desktop screen read as a stretched bar. The phone and narrow windows keep the sheet from the bottom.
  const wide = useWideLayout();
  // The web (0.11.1): a sheet is a fixed layer, which Safari keeps at the bottom of the full-height page, under the
  // keyboard. It lifts by what the keyboard covers (0 on the phone, where the keyboard controller does it).
  const lift = useKeyboardInset();
  const start = wide ? 24 : height;
  const offset = useSharedValue(start);

  useEffect(() => {
    if (!visible) {
      offset.set(start);
      return;
    }
    offset.set(
      withTiming(0, SLIDE, (finished) => {
        if (finished && onOpened) scheduleOnRN(onOpened);
      }),
    );
    // Only (re)run when the sheet opens; `onOpened` is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));

  // Only the handle strip drags, so a list or a field inside the sheet keeps its own touches.
  const drag = Gesture.Pan()
    .onUpdate((e) => {
      offset.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > DRAG_CLOSE || e.velocityY > 800) {
        offset.set(
          withTiming(height, SLIDE, (finished) => {
            if (finished) scheduleOnRN(onClose);
          }),
        );
      } else {
        offset.set(withTiming(0, SLIDE));
      }
    });

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* A Modal is its own Android window, so it needs its own keyboard provider; edge-to-edge
          windows don't resize for the keyboard, so the sheet is lifted by hand. */}
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        {/* A Modal is outside the app's gesture root on Android, so it brings its own for the handle. */}
        <GestureHandlerRootView style={{ flex: 1 }}>
          <KeyboardAvoidingView
            behavior="padding"
            automaticOffset
            style={
              wide
                ? { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl }
                : { flex: 1, justifyContent: 'flex-end', paddingBottom: lift }
            }
          >
            <Touchable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
            />
            <Animated.View
              style={[
                wide
                  ? {
                      width: '100%',
                      maxWidth: 440,
                      backgroundColor: theme.colors.surface,
                      borderRadius: radius.xl,
                      padding: spacing.xl,
                      boxShadow: `0px 16px 40px ${theme.colors.shadow}`,
                    }
                  : {
                      backgroundColor: theme.colors.surface,
                      borderTopLeftRadius: radius.xl,
                      borderTopRightRadius: radius.xl,
                      paddingHorizontal: spacing.lg,
                      paddingTop: spacing.sm,
                      // The home indicator is under the keyboard while one is open.
                      paddingBottom: (lift > 0 ? 0 : insets.bottom) + spacing.lg,
                      boxShadow: `0px -8px 30px ${theme.colors.shadow}`,
                    },
                slide,
              ]}
            >
              {wide ? null : (
                <GestureDetector gesture={drag}>
                  {/* A 32-high strip over the sheet's top edge: the handle where it always was, easy to catch. */}
                  <View style={{ height: 32, marginTop: -spacing.sm, marginBottom: -spacing.sm, paddingTop: spacing.sm, alignItems: 'center' }}>
                    <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: theme.colors.outline }} />
                  </View>
                </GestureDetector>
              )}
              {children}
            </Animated.View>
          </KeyboardAvoidingView>
        </GestureHandlerRootView>
      </KeyboardProvider>
    </Modal>
  );
}
