import { router } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { SortableList } from '@/components/SortableList';
import { Touchable } from '@/components/Touchable';
import type { Db } from '@/db/db';
import { listWallets, reorderWallets, restoreWallet } from '@/db/walletsRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { formatDayMonthYear } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import type { Wallet } from '@/types/models';
import { errorAlert } from '@/utils/errorMessage';
import { formatMoney } from '@/utils/money';
import { walletName } from '@/utils/walletNames';

const loadAll = (db: Db) => listWallets(db, { includeArchived: true });

/** A wallet card is 78 tall (name and up to two caption lines) with the list's gap under it: one row of the drag. */
const CARD_HEIGHT = 78;
const ROW_HEIGHT = CARD_HEIGHT + spacing.md;

/**
 * Manage wallets (0.7.0, §4): the active wallets (main first) with their starting balance, Add wallet, the archived
 * ones with Restore, and the "count moves" preference. A row opens the wallet's editor. Since 0.10.0 (owner's option
 * A) the others carry a grip that drags at once to change their order, with Undo; the main wallet stays first.
 */
export default function WalletsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;
  const { data, error, reload, db } = useDbQuery(loadAll);
  const countMoves = useAppStore((s) => s.countMoves);
  const setCountMoves = useAppStore((s) => s.setCountMoves);
  const wallets = data ?? [];
  const active = wallets.filter((w) => !w.archived_at);
  const archived = wallets.filter((w) => w.archived_at);
  const main = active.find((w) => w.is_main);
  const others = active.filter((w) => !w.is_main);
  const canReorder = others.length >= 2;
  const [dragging, setDragging] = useState(false);

  const reorder = async (next: Wallet[]) => {
    const before = others.map((w) => w.id);
    try {
      await reorderWallets(db, next.map((w) => w.id));
      useAppStore.getState().invalidateData();
      showToast({
        message: t('toast.order.saved'),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await reorderWallets(db, before);
          useAppStore.getState().invalidateData();
        },
      });
    } catch (e) {
      const { title, message } = errorAlert(e, translator);
      showAlert(title, message);
      void reload();
    }
  };

  const restore = useCallback(
    async (w: Wallet) => {
      try {
        await restoreWallet(db, w.id);
        useAppStore.getState().invalidateData();
        showToast({ message: t('toast.wallet.restored', { name: walletName(w, translator) }) });
      } catch (e) {
        const { title, message } = errorAlert(e, translator);
        showAlert(title, message);
      }
    },
    [db, t, translator],
  );

  const startText = (w: Wallet) =>
    w.kind === 'card'
      ? t('card.terms', { day: w.statement_day ?? 1, days: w.due_after_days ?? 1 })
      : w.balance_since
        ? t('wallet.startText', { amount: formatMoney(w.start_balance, 'IDR'), date: formatDayMonthYear(new Date(w.balance_since), lang) })
        : t('wallet.startText.unset');

  const chevron = (
    <View style={{ width: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="chevron-forward" size={18} color={c.textMuted} />
    </View>
  );

  // The card: the tappable part opens the editor; `trailing` is the grip, the main wallet's lock, or a chevron.
  const walletCard = (w: Wallet, trailing: ReactNode) => (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, backgroundColor: c.surface, boxShadow: theme.shadow }}>
      <Touchable
        // A credit card opens its own screen (0.15.0); a wallet its editor.
        onPress={() => router.push(w.kind === 'card' ? { pathname: '/wallet/[id]', params: { id: w.id } } : { pathname: '/wallet/edit', params: { id: w.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${walletName(w, translator)}, ${startText(w)}`}
        style={({ pressed, hovered }) => ({
          flex: 1,
          alignSelf: 'stretch',
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingLeft: spacing.md,
          borderTopLeftRadius: radius.lg,
          borderBottomLeftRadius: radius.lg,
          backgroundColor: pressed || hovered ? c.track : 'transparent',
        })}
      >
        <CategoryBadge icon={w.icon} tint={w.tint} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading" numberOfLines={1}>
            {walletName(w, translator)}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {startText(w)}
          </AppText>
        </View>
      </Touchable>
      {trailing}
    </View>
  );

  return (
    <ScrollView scrollEnabled={!dragging} style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + spacing.xl }}>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {canReorder ? (
        <AppText variant="caption" tone="muted" style={{ paddingHorizontal: spacing.xs }}>
          {t('wallet.reorderHint')}
        </AppText>
      ) : null}
      {main ? (
        <View style={{ height: CARD_HEIGHT }}>
          {walletCard(
            main,
            canReorder ? (
              <View accessible accessibilityLabel={t('wallet.mainFirst')} style={{ width: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="lock-closed-outline" size={16} color={c.textMuted} />
              </View>
            ) : (
              chevron
            ),
          )}
        </View>
      ) : null}
      {canReorder ? (
        <SortableList
          items={others}
          keyOf={(w) => w.id}
          rowHeight={ROW_HEIGHT}
          activation="immediate"
          handleWidth={44}
          labelOf={(w) => walletName(w, translator)}
          onReorder={(next) => void reorder(next)}
          onDragStateChange={setDragging}
          renderRow={(w, handle) => <View style={{ height: CARD_HEIGHT }}>{walletCard(w, handle)}</View>}
        />
      ) : (
        others.map((w) => (
          <View key={w.id} style={{ height: CARD_HEIGHT }}>
            {walletCard(w, chevron)}
          </View>
        ))
      )}
      <Button label={t('wallet.add')} icon="add" kind="soft" onPress={() => router.push('/wallet/edit')} />

      {archived.length > 0 ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
          <AppText variant="label" tone="muted">
            {t('wallet.archived')}
          </AppText>
          {archived.map((w) => (
            <Card key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <CategoryBadge icon={w.icon} tint={w.tint} dimmed />
              <AppText variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {walletName(w, translator)}
              </AppText>
              <Button label={t('common.restore')} kind="soft" size="sm" onPress={() => void restore(w)} />
            </Card>
          ))}
        </View>
      ) : null}

      <Card style={{ gap: spacing.sm, marginTop: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <AppText variant="label" style={{ flex: 1 }}>
            {t('wallet.countMoves')}
          </AppText>
          <Switch
            value={countMoves}
            onValueChange={setCountMoves}
            accessibilityLabel={t('wallet.countMoves')}
            trackColor={{ false: c.track, true: c.primary }}
            thumbColor={c.surface}
          />
        </View>
        <AppText variant="caption" tone="muted">
          {t('wallet.countMoves.hint')}
        </AppText>
      </Card>
    </ScrollView>
  );
}
