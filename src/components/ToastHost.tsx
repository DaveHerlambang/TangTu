import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  FadeOutUp,
  SlideInUp,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { useT } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { useToastStore, type ToastKind } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { TOAST_ICON_COLORS, fonts, spacing, toastColors } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import { errorAlert } from '@/utils/errorMessage';

const DEFAULT_DURATION = 5000;
const HEIGHT = 44;
const RING = 20;
const RING_STROKE = 2.5;
const RING_R = (RING - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_R;
/** Pushed up this far (or flicked up), the toast goes away. */
const SWIPE_AWAY = -24;
/** Hairlines and the ring's track: the capsule is dark in every theme. */
const FAINT = 'rgba(255, 255, 255, 0.16)';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const KIND_ICON: Record<ToastKind, { name: IconName; color: string }> = {
  done: { name: 'checkmark-circle', color: TOAST_ICON_COLORS.done },
  deleted: { name: 'trash-outline', color: TOAST_ICON_COLORS.muted },
  archived: { name: 'archive-outline', color: TOAST_ICON_COLORS.muted },
};

/**
 * True while a screen reader (VoiceOver, TalkBack) is on. Always false on the web: it can't be asked there, and
 * react-native-web answers "on" to everyone, which would keep every toast up.
 */
function useScreenReader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((v) => alive && setOn(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
}

/**
 * App-wide toast (0.14.1, owner's option B "Pulau ringkas"): a small dark capsule at the top centre that hugs its content
 * (top, so it never fights the FAB or the tab bar): an icon, the message, and the action ("Undo") with a ring that runs
 * down the time left. Holding it stops the clock; pushing it up closes it; tapping the message closes it. With a screen
 * reader on, a toast with an action stays until it is closed (the clock would beat the reader).
 */
export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const dismiss = useToastStore((s) => s.dismiss);
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const translator = useT();
  const { t } = translator;
  const screenReader = useScreenReader();
  const c = theme.colors;

  // 0 → 1 over the toast's time; reaching 1 closes it. Held, it stops; let go, it runs on from there.
  const elapsed = useSharedValue(0);
  const dragY = useSharedValue(0);
  const total = toast?.duration ?? DEFAULT_DURATION;
  const id = toast?.id ?? 0;
  const waits = toast !== null && !(screenReader && toast.actionLabel);

  const run = (toastId: number) => {
    const left = Math.max(0, 1 - elapsed.get()) * total;
    elapsed.set(
      withTiming(1, { duration: left, easing: Easing.linear }, (finished) => {
        if (finished) scheduleOnRN(dismiss, toastId);
      }),
    );
  };
  const hold = () => cancelAnimation(elapsed);

  useEffect(() => {
    if (!toast) return;
    cancelAnimation(elapsed);
    elapsed.set(0);
    dragY.set(0);
    if (waits) run(toast.id);
    return () => cancelAnimation(elapsed);
    // `run` reads only shared values and the toast's time; its id and whether it waits decide a restart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, waits]);

  const pan = Gesture.Pan()
    .onBegin(() => {
      if (waits) scheduleOnRN(hold);
    })
    .onUpdate((e) => {
      // Up follows the finger; down only gives a little, so it's clear which way closes it.
      dragY.set(e.translationY < 0 ? e.translationY : e.translationY * 0.15);
    })
    .onEnd((e) => {
      if (dragY.get() < SWIPE_AWAY || e.velocityY < -500) {
        scheduleOnRN(dismiss, id);
      } else {
        dragY.set(withSpring(0));
      }
    })
    .onFinalize(() => {
      if (waits) scheduleOnRN(run, id);
    });

  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.get() }],
    opacity: 1 + Math.min(0, dragY.get()) / 80,
  }));
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * elapsed.get() }));

  if (!toast) return null;
  const { fill, ink } = toastColors(theme);
  const icon = KIND_ICON[toast.kind ?? 'done'];
  const hasAction = Boolean(toast.actionLabel);

  return (
    <Animated.View
      key={toast.id}
      entering={SlideInUp.duration(220)}
      exiting={FadeOutUp.duration(180)}
      pointerEvents="box-none"
      // Centred; the capsule hugs its content and stops at 560 on a wide web window (0.6.0).
      style={{ position: 'absolute', top: insets.top + spacing.sm, left: spacing.lg, right: spacing.lg, zIndex: 1000, alignItems: 'center' }}
    >
      <GestureDetector gesture={pan}>
        <Animated.View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[
            {
              maxWidth: 560,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm + 2,
              minHeight: HEIGHT,
              paddingLeft: spacing.md + 2,
              paddingRight: hasAction ? 6 : spacing.lg,
              borderRadius: HEIGHT / 2,
              backgroundColor: fill,
              borderWidth: theme.isDark ? 1 : 0,
              borderColor: c.border,
              boxShadow: `0px 10px 24px ${c.shadow}`,
            },
            lift,
          ]}
        >
          <Touchable
            onPress={() => dismiss(toast.id)}
            accessibilityLabel={toast.message}
            accessibilityHint={t('toast.closeHint')}
            style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, paddingVertical: spacing.sm + 2 }}
          >
            <Icon name={icon.name} size={18} color={icon.color} />
            <AppText variant="label" style={{ color: ink, flexShrink: 1 }} numberOfLines={2}>
              {toast.message}
            </AppText>
          </Touchable>
          {hasAction && (
            <>
              <View style={{ width: 1, height: 18, backgroundColor: FAINT }} />
              <Touchable
                onPress={() => {
                  dismiss(toast.id, true);
                  const action = toast.onAction;
                  if (!action) return;
                  // An Undo that fails says so (§5; 0.6.6 — it used to fail silently), and every screen re-reads so
                  // nothing shows what didn't happen.
                  Promise.resolve()
                    .then(action)
                    .catch((e: unknown) => {
                      const { title, message } = errorAlert(e, translator);
                      showAlert(title, message);
                      useAppStore.getState().invalidateData();
                    });
                }}
                accessibilityRole="button"
                hitSlop={8}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: spacing.sm + 2,
                  paddingVertical: spacing.sm,
                  borderRadius: HEIGHT / 2,
                  ...pressScale(pressed, 'link'),
                })}
              >
                {/* The time left: a full ring that runs down; a screen-reader toast keeps it full (it waits). */}
                <Svg width={RING} height={RING} accessibilityElementsHidden importantForAccessibility="no">
                  <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={FAINT} strokeWidth={RING_STROKE} fill="none" />
                  <AnimatedCircle
                    cx={RING / 2}
                    cy={RING / 2}
                    r={RING_R}
                    stroke={c.toastAction}
                    strokeWidth={RING_STROKE}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${RING_LENGTH} ${RING_LENGTH}`}
                    animatedProps={ringProps}
                    transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
                  />
                </Svg>
                <AppText variant="label" style={{ color: c.toastAction, fontFamily: fonts.extrabold }}>
                  {toast.actionLabel}
                </AppText>
              </Touchable>
            </>
          )}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
