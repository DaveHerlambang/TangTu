import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { radius, spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';

const ACTION_WIDTH = 84;
/** A swipe starts only after this much sideways travel… */
const ACTIVATE_X = 15;
/** …and gives the touch back to the list once it has moved this far up or down first. */
const FAIL_Y = 10;
const SPRING = { damping: 22, stiffness: 240, overshootClamping: true } as const;

export interface SwipeAction {
  key: string;
  label: string;
  icon: IconName;
  /** Replaces `icon` when the button needs a drawn icon (e.g. the thumbtack). */
  iconNode?: ReactNode;
  /** Button fill. */
  color: string;
  /** Icon and label color. */
  contentColor: string;
  accessibilityLabel?: string;
  onPress: () => void;
}

/** The one row that is open, so opening another (or scrolling the list) closes it. */
let closeOpen: (() => void) | null = null;

/** Closes the open row, if any: lists call it when they scroll (0.9.0). */
export function closeOpenSwipe() {
  closeOpen?.();
}

function Actions({
  offset,
  width,
  actions,
  onPress,
}: {
  offset: SharedValue<number>;
  width: number;
  actions: SwipeAction[];
  onPress: (a: SwipeAction) => void;
}) {
  // Fade in with the swipe so the buttons never show through translucent cards at rest.
  const style = useAnimatedStyle(() => {
    const progress = width > 0 ? Math.min(1, -offset.get() / width) : 0;
    return { opacity: interpolate(progress, [0, 0.3, 1], [0, 0.6, 1]), transform: [{ scale: interpolate(progress, [0, 1], [0.8, 1]) }] };
  });

  return (
    <Animated.View
      style={[{ position: 'absolute', top: 0, bottom: 0, right: 0, flexDirection: 'row', paddingLeft: spacing.md, gap: spacing.sm }, style]}
    >
      {actions.map((a) => (
        <View key={a.key} style={{ width: ACTION_WIDTH }}>
          <Touchable
            onPress={() => onPress(a)}
            accessibilityRole="button"
            accessibilityLabel={a.accessibilityLabel ?? a.label}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              borderRadius: radius.lg,
              backgroundColor: a.color,
              ...pressScale(pressed, 'button'),
            })}
          >
            {a.iconNode ?? <Icon name={a.icon} size={22} color={a.contentColor} />}
            <AppText variant="label" style={{ color: a.contentColor }}>
              {a.label}
            </AppText>
          </Touchable>
        </View>
      ))}
    </Animated.View>
  );
}

/**
 * Swipe a row left to reveal its action buttons (§5: Again · Edit · Delete). TangTu's own since 0.9.0: the library's
 * swipeable row (react-native-gesture-handler 3.3) left `touch-action: none` on every row in the web app, so a scroll
 * that started on a row did nothing, and it opened on any 10 pt sideways drift. Here a swipe needs 15 pt sideways
 * before 10 pt up or down, the list keeps vertical scrolling (`pan-y`), and only one row is open at a time; scrolling
 * or tapping the row closes it.
 */
export function SwipeActions({ children, actions }: { children: ReactNode; actions: SwipeAction[] }) {
  const width = spacing.md + actions.length * ACTION_WIDTH + (actions.length - 1) * spacing.sm;
  const offset = useSharedValue(0);
  const start = useSharedValue(0);
  const [open, setOpen] = useState(false);

  // Stable (it only uses the shared value and the state setter), so it can stand for this row in `closeOpen`.
  const close = useCallback(() => {
    offset.set(withSpring(0, SPRING));
    setOpen(false);
  }, [offset]);

  // Becomes the open row (closing the one before), or stops being it.
  const settle = useCallback(
    (isOpen: boolean) => {
      setOpen(isOpen);
      if (isOpen) {
        if (closeOpen && closeOpen !== close) closeOpen();
        closeOpen = close;
      } else if (closeOpen === close) {
        closeOpen = null;
      }
    },
    [close],
  );
  useEffect(
    () => () => {
      if (closeOpen === close) closeOpen = null;
    },
    [close],
  );

  const pan = Gesture.Pan()
    .activeOffsetX([-ACTIVATE_X, ACTIVATE_X])
    .failOffsetY([-FAIL_Y, FAIL_Y])
    .onStart(() => {
      start.set(offset.get());
    })
    .onUpdate((e) => {
      offset.set(Math.min(0, Math.max(-width, start.get() + e.translationX)));
    })
    .onEnd((e) => {
      // Where the row would land with the flick's speed: past half way opens it.
      const isOpen = offset.get() + e.velocityX * 0.1 < -width / 2;
      offset.set(withSpring(isOpen ? -width : 0, { ...SPRING, velocity: e.velocityX }));
      scheduleOnRN(settle, isOpen);
    });

  const content = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  // Close the row first, then run the action (which may show a confirmation).
  const press = (action: SwipeAction) => {
    close();
    settle(false);
    action.onPress();
  };

  return (
    <View>
      <Actions offset={offset} width={width} actions={actions} onPress={press} />
      <GestureDetector gesture={pan} touchAction="pan-y">
        <Animated.View style={content}>
          {children}
          {open ? (
            // While open, a tap on the row closes it instead of opening the transaction.
            <Touchable
              onPress={() => {
                close();
                settle(false);
              }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
