import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SortableGrid } from '@/components/SortableGrid';
import { Touchable } from '@/components/Touchable';
import { listArchivedCategories, listCategories, putCategory, reorderCategories, restoreCategory } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import { CATEGORY_KINDS, type Category, type CategoryKind } from '@/types/models';
import { categoryName } from '@/utils/categoryNames';
import { errorAlert } from '@/utils/errorMessage';
import { showAlert } from '@/store/useDialogStore';

const ROW_HEIGHT = 60;
/** A tile of the reorder grid: badge and a name of up to two lines. */
const TILE_HEIGHT = 92;

/**
 * Manage categories (§4, §7): Expense | Income, tap a row to edit (archive and delete live in the editor), add from
 * templates, and archived ones with Restore. Reordering is a mode of its own since 0.10.0 (owner's option B, so a
 * scroll can never move a category): "Reorder" turns the list into a grid of tiles to hold and drag, each drop saved
 * at once, and Done ends it with Undo for the whole round.
 */
export default function CategoriesScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;
  const [kind, setKind] = useState<CategoryKind>('EXPENSE');
  const [dragging, setDragging] = useState(false);
  const [reordering, setReordering] = useState(false);
  /** The order when "Reorder" was tapped: what Undo after Done puts back. */
  const startOrder = useRef<{ kind: CategoryKind; ids: string[] } | null>(null);
  /** The order after the latest drop, known the moment it lands (the list read back from the database comes later). */
  const droppedOrder = useRef<string[] | null>(null);

  const load = useCallback(
    async (db: Db) => ({ active: await listCategories(db, kind), archived: await listArchivedCategories(db, kind) }),
    [kind],
  );
  const { data, db, reload } = useDbQuery(load);
  const active = data?.active ?? [];
  const archived = data?.archived ?? [];

  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  const reorder = async (next: Category[]) => {
    droppedOrder.current = next.map((cat) => cat.id);
    try {
      await reorderCategories(db, kind, next.map((cat) => cat.id));
      await reload();
    } catch (e) {
      fail(e);
    }
  };

  const startReorder = () => {
    startOrder.current = { kind, ids: active.map((cat) => cat.id) };
    droppedOrder.current = null;
    setReordering(true);
  };

  const finishReorder = useCallback(() => {
    setReordering(false);
    const start = startOrder.current;
    startOrder.current = null;
    // Done right after a drop still offers Undo: compare with the dropped order, not the list read back from the database.
    const now = droppedOrder.current ?? start?.ids ?? [];
    if (!start || start.kind !== kind || start.ids.join('|') === now.join('|')) return;
    showToast({
      message: t('toast.order.saved'),
      actionLabel: t('common.undo'),
      onAction: async () => {
        await reorderCategories(db, start.kind, start.ids);
        await reload();
      },
    });
  }, [db, kind, reload, t]);

  // Android's Back ends the mode (every drop is saved already) instead of leaving the screen.
  useFocusEffect(
    useCallback(() => {
      if (!reordering) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        finishReorder();
        return true;
      });
      return () => sub.remove();
    }, [reordering, finishReorder]),
  );

  const changeKind = (next: CategoryKind) => {
    if (reordering) finishReorder();
    setKind(next);
  };

  const headerRight = reordering
    ? () => <Button label={t('common.done')} size="sm" onPress={finishReorder} style={{ marginRight: spacing.sm }} />
    : active.length >= 2
      ? () => (
          <Touchable
            onPress={startReorder}
            accessibilityRole="button"
            hitSlop={8}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4, marginRight: spacing.sm, ...pressScale(pressed, 'link') })}
          >
            <Icon name="swap-vertical-outline" size={18} color={c.primaryText} />
            <AppText variant="label" style={{ color: c.primaryText }}>
              {t('list.reorder')}
            </AppText>
          </Touchable>
        )
      : undefined;

  const restore = async (category: Category) => {
    try {
      await restoreCategory(db, category.id);
      useAppStore.getState().invalidateData();
      showToast({
        message: t('toast.category.restored', { name: categoryName(category, lang) }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await putCategory(db, category);
          useAppStore.getState().invalidateData();
        },
      });
    } catch (e) {
      fail(e);
    }
  };

  return (
    <ScrollView
      scrollEnabled={!dragging}
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
    >
      <Stack.Screen options={{ title: t(reordering ? 'list.reorder' : 'screen.categories'), headerRight, headerBackVisible: !reordering, headerLeft: reordering ? () => null : undefined, gestureEnabled: !reordering }} />
      <SegmentedControl
        options={CATEGORY_KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))}
        value={kind}
        onChange={changeKind}
      />

      {data && active.length === 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.track }}>
            <Icon name="pricetags-outline" size={20} color={c.text} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="heading">{t(`categories.empty.${kind}`)}</AppText>
            <AppText variant="caption" tone="muted">
              {t('categories.empty.body')}
            </AppText>
          </View>
        </Card>
      ) : reordering ? (
        <View style={{ gap: spacing.md }}>
          <Card style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
            <Icon name="reorder-three-outline" size={18} color={c.primaryText} />
            <AppText variant="caption" style={{ flex: 1 }}>
              {t('categories.reorder.hint')}
            </AppText>
          </Card>
          <SortableGrid
            items={active}
            keyOf={(cat) => String(cat.id)}
            labelOf={(cat) => categoryName(cat, lang)}
            onReorder={(next) => void reorder(next)}
            onDragStateChange={setDragging}
            tileHeight={TILE_HEIGHT}
            renderTile={(cat) => (
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingHorizontal: 4,
                  borderRadius: radius.md,
                  backgroundColor: c.surface,
                  boxShadow: theme.shadow,
                }}
              >
                <CategoryBadge icon={cat.icon} tint={cat.tint} />
                <AppText variant="caption" numberOfLines={2} style={{ textAlign: 'center' }}>
                  {categoryName(cat, lang)}
                </AppText>
              </View>
            )}
          />
        </View>
      ) : active.length > 0 ? (
        <Card padded={false} style={{ paddingVertical: spacing.xs }}>
          {active.map((cat) => {
            const name = categoryName(cat, lang);
            return (
              <Touchable
                key={cat.id}
                onPress={() => router.push({ pathname: '/category/edit', params: { id: String(cat.id) } })}
                accessibilityRole="button"
                accessibilityLabel={t('categories.edit', { name })}
                style={({ pressed, hovered }) => ({
                  height: ROW_HEIGHT,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.md,
                  backgroundColor: pressed || hovered ? c.track : 'transparent',
                })}
              >
                <CategoryBadge icon={cat.icon} tint={cat.tint} />
                <AppText variant="body" numberOfLines={1} style={{ flex: 1 }}>
                  {name}
                </AppText>
                <Icon name="chevron-forward" size={18} color={c.textMuted} />
              </Touchable>
            );
          })}
        </Card>
      ) : null}

      {reordering ? null : (
      <Button
        label={t('categories.add')}
        kind="soft"
        icon="add"
        onPress={() => router.push({ pathname: '/category/edit', params: { kind } })}
      />
      )}

      {!reordering && archived.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <View style={{ paddingHorizontal: spacing.xs }}>
            <AppText variant="label" tone="muted">
              {t('categories.archived')}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t('categories.archived.hint')}
            </AppText>
          </View>
          <Card padded={false} style={{ paddingVertical: spacing.xs }}>
            {archived.map((cat) => {
              const name = categoryName(cat, lang);
              return (
                <View key={cat.id} style={{ minHeight: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md }}>
                  <Touchable
                    onPress={() => router.push({ pathname: '/category/edit', params: { id: String(cat.id) } })}
                    accessibilityRole="button"
                    accessibilityLabel={t('categories.edit', { name })}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: ROW_HEIGHT }}
                  >
                    <CategoryBadge icon={cat.icon} tint={cat.tint} dimmed />
                    <AppText variant="body" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
                      {name}
                    </AppText>
                  </Touchable>
                  <Button
                    label={t('common.restore')}
                    size="sm"
                    kind="soft"
                    accessibilityLabel={t('categories.restore', { name })}
                    onPress={() => void restore(cat)}
                  />
                </View>
              );
            })}
          </Card>
        </View>
      )}
    </ScrollView>
  );
}
