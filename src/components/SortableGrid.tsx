import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { webKeys } from '@/components/SortableList';
import { useT } from '@/i18n';
import { gridCell, gridIndexAt, moveItem } from '@/utils/reorder';

interface SortableGridProps<T> {
  items: T[];
  keyOf: (item: T) => string;
  /** The tile's name, for its screen-reader label ("Move Food"). */
  labelOf: (item: T) => string;
  renderTile: (item: T) => ReactNode;
  onReorder: (items: T[]) => void;
  /** Lets a parent ScrollView stop scrolling while a tile is held. */
  onDragStateChange?: (dragging: boolean) => void;
  columns?: number;
  tileHeight?: number;
  gap?: number;
}

const LONG_PRESS_MS = 150;
const SETTLE = { duration: 180 };
const impact = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
const tick = () => void Haptics.selectionAsync();

/**
 * Tiles in a grid that can be put in a new order (0.10.0: the categories' "Reorder" mode, owner's option B). Hold a
 * tile a moment and drag it; the others slide out of the way in reading order and the new order is reported on drop.
 * Screen readers move a tile with the adjust actions, the web's keyboard with the arrow keys. The sibling of
 * SortableList (rows); both share the arithmetic in utils/reorder.
 */
export function SortableGrid<T>({
  items,
  keyOf,
  labelOf,
  renderTile,
  onReorder,
  onDragStateChange,
  columns = 4,
  tileHeight = 88,
  gap = 8,
}: SortableGridProps<T>) {
  const [width, setWidth] = useState(0);
  const keys = items.map(keyOf);
  const order = useSharedValue<string[]>(keys);
  const keyOrder = keys.join('|');
  useEffect(() => {
    order.set(keys);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the order of tiles
  }, [keyOrder]);

  const tileWidth = width > 0 ? (width - gap * (columns - 1)) / columns : 0;
  const rows = Math.ceil(items.length / columns);

  const drop = (finalOrder: string[]) => {
    const byKey = new Map(items.map((item) => [keyOf(item), item]));
    const next = finalOrder.map((k) => byKey.get(k)).filter((x): x is T => x !== undefined);
    if (next.some((item, i) => item !== items[i])) onReorder(next);
  };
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
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: rows > 0 ? rows * (tileHeight + gap) - gap : 0 }}
    >
      {tileWidth > 0
        ? items.map((item, index) => {
            const key = keyOf(item);
            return (
              <Tile
                key={key}
                id={key}
                initialIndex={index}
                count={items.length}
                order={order}
                columns={columns}
                tileWidth={tileWidth}
                tileHeight={tileHeight}
                gap={gap}
                label={labelOf(item)}
                onDrop={drop}
                onMove={(delta) => moveBy(key, delta)}
                onDragStateChange={onDragStateChange}
              >
                {renderTile(item)}
              </Tile>
            );
          })
        : null}
    </View>
  );
}

interface TileProps {
  id: string;
  initialIndex: number;
  count: number;
  order: SharedValue<string[]>;
  columns: number;
  tileWidth: number;
  tileHeight: number;
  gap: number;
  label: string;
  onDrop: (order: string[]) => void;
  onMove: (delta: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
  children: ReactNode;
}

function Tile({ id, initialIndex, count, order, columns, tileWidth, tileHeight, gap, label, onDrop, onMove, onDragStateChange, children }: TileProps) {
  const { t } = useT();
  const notifyDrag = (dragging: boolean) => onDragStateChange?.(dragging);
  const start = gridCell(initialIndex, columns, tileWidth, tileHeight, gap);
  const x = useSharedValue(start.x);
  const y = useSharedValue(start.y);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const dragging = useSharedValue(false);
  const lastRow = Math.ceil(count / columns) - 1;

  // When another tile moves past this one (or the width changes), slide into its cell.
  useAnimatedReaction(
    () => order.get().indexOf(id),
    (index) => {
      if (index < 0 || dragging.get()) return;
      const cell = gridCell(index, columns, tileWidth, tileHeight, gap);
      x.set(withTiming(cell.x, SETTLE));
      y.set(withTiming(cell.y, SETTLE));
    },
    [tileWidth],
  );

  const pan = Gesture.Pan()
    .activateAfterLongPress(LONG_PRESS_MS)
    .onStart(() => {
      dragging.set(true);
      startX.set(x.get());
      startY.set(y.get());
      scheduleOnRN(impact);
      scheduleOnRN(notifyDrag, true);
    })
    .onUpdate((e) => {
      const nx = Math.min(Math.max(startX.get() + e.translationX, 0), (columns - 1) * (tileWidth + gap));
      const ny = Math.min(Math.max(startY.get() + e.translationY, 0), lastRow * (tileHeight + gap));
      x.set(nx);
      y.set(ny);
      const current = order.get();
      const next = moveItem(current, current.indexOf(id), gridIndexAt(nx, ny, columns, tileWidth, tileHeight, gap, count));
      if (next !== current) {
        order.set([...next]);
        scheduleOnRN(tick);
      }
    })
    .onFinalize(() => {
      if (!dragging.get()) return;
      dragging.set(false);
      const finalOrder = order.get();
      const cell = gridCell(finalOrder.indexOf(id), columns, tileWidth, tileHeight, gap);
      x.set(withTiming(cell.x, SETTLE));
      y.set(withTiming(cell.y, SETTLE));
      scheduleOnRN(onDrop, finalOrder);
      scheduleOnRN(notifyDrag, false);
    });

  const style = useAnimatedStyle(() => {
    const active = dragging.get();
    return {
      transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: withTiming(active ? 1.06 : 1, SETTLE) }],
      zIndex: active ? 10 : 0,
      opacity: withTiming(active ? 0.95 : 1, SETTLE),
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible
        focusable
        accessibilityRole="adjustable"
        accessibilityLabel={t('list.reorderItem', { name: label })}
        accessibilityHint={t('list.reorderHint')}
        accessibilityActions={[
          { name: 'increment', label: t('list.moveLater') },
          { name: 'decrement', label: t('list.moveEarlier') },
        ]}
        onAccessibilityAction={(e) => onMove(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        {...(Platform.OS === 'web' ? webKeys(onMove, { earlier: ['ArrowUp', 'ArrowLeft'], later: ['ArrowDown', 'ArrowRight'] }) : null)}
        style={[{ position: 'absolute', left: 0, top: 0, width: tileWidth, height: tileHeight, cursor: 'grab' }, style]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
