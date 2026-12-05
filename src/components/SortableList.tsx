import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/components/Icon';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/themes';
import { moveItem } from '@/utils/reorder';

interface SortableListProps<T> {
  items: T[];
  keyOf: (item: T) => string;
  /** Every row has the same height, which keeps the drag math simple and jank-free. */
  rowHeight: number;
  disabled?: boolean;
  /** Render a row; place `handle` where the drag grip should go. */
  renderRow: (item: T, handle: ReactNode) => ReactNode;
  onReorder: (items: T[]) => void;
  /** Lets a parent ScrollView stop scrolling while a row is held. */
  onDragStateChange?: (dragging: boolean) => void;
  /**
   * How a drag starts: `longPress` (hold the grip a moment, the default) or `immediate` (the grip drags at once, for a
   * grip that is always shown and does nothing else: Manage wallets, 0.10.0).
   */
  activation?: 'longPress' | 'immediate';
  /** The grip's width (its height is the row's). 44 meets the touch-target size where the grip is the only way in. */
  handleWidth?: number;
  /** The row's name, for the grip's screen-reader label ("Move Savings"). */
  labelOf?: (item: T) => string;
}

const LONG_PRESS_MS = 150;
const SETTLE = { duration: 180 };

const impact = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
const tick = () => void Haptics.selectionAsync();

/**
 * Small, dependency-free sortable list (gesture-handler + Reanimated). Long-press a row's
 * grip, drag, and the other rows slide out of the way; the new order is reported on drop.
 */
export function SortableList<T>({
  items,
  keyOf,
  rowHeight,
  disabled,
  renderRow,
  onReorder,
  onDragStateChange,
  activation = 'longPress',
  handleWidth = 32,
  labelOf,
}: SortableListProps<T>) {
  const keys = items.map(keyOf);
  const order = useSharedValue<string[]>(keys);

  // Adopt the parent's order whenever it changes: rows added or removed, or an order from elsewhere (Undo, 0.10.0).
  // The order coming back from the database after a drop already matches what the user sees, so nothing moves.
  const keyOrder = keys.join('|');
  useEffect(() => {
    order.set(keys);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the order of rows, see above
  }, [keyOrder]);

  const drop = (finalOrder: string[]) => {
    const byKey = new Map(items.map((item) => [keyOf(item), item]));
    const next = finalOrder.map((k) => byKey.get(k)).filter((x): x is T => x !== undefined);
    if (next.some((item, i) => item !== items[i])) onReorder(next);
  };

  // One place up or down without dragging (0.10.0): screen readers' adjust actions and, on the web, the arrow keys.
  const moveBy = (key: string, delta: number) => {
    const current = order.get();
    const from = current.indexOf(key);
    const next = moveItem(current, from, from + delta);
    if (next === current) return;
    order.set([...next]);
    tick();
    drop([...next]);
  };

  return (
    <View style={{ height: items.length * rowHeight }}>
      {items.map((item, index) => {
        const key = keyOf(item);
        return (
          <SortableRow
            key={key}
            id={key}
            initialIndex={index}
            count={items.length}
            order={order}
            rowHeight={rowHeight}
            disabled={disabled}
            onDrop={drop}
            onDragStateChange={onDragStateChange}
            activation={activation}
            handleWidth={handleWidth}
            label={labelOf?.(item)}
            onMove={(delta) => moveBy(key, delta)}
          >
            {(handle) => renderRow(item, handle)}
          </SortableRow>
        );
      })}
    </View>
  );
}

interface SortableRowProps {
  id: string;
  initialIndex: number;
  count: number;
  order: SharedValue<string[]>;
  rowHeight: number;
  disabled?: boolean;
  onDrop: (order: string[]) => void;
  onDragStateChange?: (dragging: boolean) => void;
  activation: 'longPress' | 'immediate';
  handleWidth: number;
  label?: string;
  onMove: (delta: number) => void;
  children: (handle: ReactNode) => ReactNode;
}

function SortableRow({
  id,
  initialIndex,
  count,
  order,
  rowHeight,
  disabled,
  onDrop,
  onDragStateChange,
  activation,
  handleWidth,
  label,
  onMove,
  children,
}: SortableRowProps) {
  const notifyDrag = (dragging: boolean) => onDragStateChange?.(dragging);
  const { t } = useT();
  const { theme } = useTheme();
  const top = useSharedValue(initialIndex * rowHeight);
  const startTop = useSharedValue(0);
  const dragging = useSharedValue(false);

  // Shared values use .get()/.set() (not .value) so the React Compiler can reason about them.

  // When another row moves past this one, slide into the freed slot.
  useAnimatedReaction(
    () => order.get().indexOf(id),
    (index, previous) => {
      if (index >= 0 && index !== previous && !dragging.get()) top.set(withTiming(index * rowHeight, SETTLE));
    },
  );

  const base = Gesture.Pan().enabled(!disabled);
  const pan = (activation === 'immediate' ? base.minDistance(2) : base.activateAfterLongPress(LONG_PRESS_MS))
    .onStart(() => {
      dragging.set(true);
      startTop.set(top.get());
      scheduleOnRN(impact);
      scheduleOnRN(notifyDrag, true);
    })
    .onUpdate((e) => {
      const y = Math.min(Math.max(startTop.get() + e.translationY, 0), (count - 1) * rowHeight);
      top.set(y);
      const current = order.get();
      const next = moveItem(current, current.indexOf(id), Math.round(y / rowHeight));
      if (next !== current) {
        order.set([...next]);
        scheduleOnRN(tick);
      }
    })
    .onFinalize(() => {
      if (!dragging.get()) return;
      dragging.set(false);
      const finalOrder = order.get();
      top.set(withTiming(finalOrder.indexOf(id) * rowHeight, SETTLE));
      scheduleOnRN(onDrop, finalOrder);
      scheduleOnRN(notifyDrag, false);
    });

  const style = useAnimatedStyle(() => {
    const active = dragging.get();
    return {
      transform: [{ translateY: top.get() }, { scale: withTiming(active ? 1.02 : 1, SETTLE) }],
      zIndex: active ? 10 : 0,
      backgroundColor: active ? theme.colors.surface : 'transparent',
      borderRadius: radius.sm,
      opacity: withTiming(active ? 0.96 : 1, SETTLE),
    };
  });

  const handle = disabled ? null : (
    <GestureDetector gesture={pan}>
      <View
        accessible
        focusable
        accessibilityRole="adjustable"
        accessibilityLabel={label ? t('list.reorderItem', { name: label }) : t('list.reorder')}
        accessibilityHint={t(activation === 'immediate' ? 'list.dragHint' : 'list.reorderHint')}
        accessibilityActions={[
          { name: 'increment', label: t('list.moveLater') },
          { name: 'decrement', label: t('list.moveEarlier') },
        ]}
        onAccessibilityAction={(e) => onMove(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        {...(Platform.OS === 'web' ? webKeys(onMove) : null)}
        hitSlop={8}
        style={{ width: handleWidth, height: rowHeight, alignItems: 'center', justifyContent: 'center', cursor: 'grab' }}
      >
        <Icon name="reorder-three-outline" size={20} />
      </View>
    </GestureDetector>
  );

  return (
    <Animated.View style={[{ position: 'absolute', left: 0, right: 0, height: rowHeight }, style]}>
      {children(handle)}
    </Animated.View>
  );
}

/**
 * The web's keyboard way to reorder (0.10.0): with the grip focused (Tab), ↑ and ↓ move the row one place. A View
 * takes `onKeyDown` on the web (react-native-web) though React Native's types don't list it.
 */
export function webKeys(onMove: (delta: number) => void, keys: { earlier: string[]; later: string[] } = { earlier: ['ArrowUp'], later: ['ArrowDown'] }) {
  return {
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      const delta = keys.earlier.includes(e.key) ? -1 : keys.later.includes(e.key) ? 1 : 0;
      if (delta === 0) return;
      e.preventDefault();
      onMove(delta);
    },
  } as object;
}
