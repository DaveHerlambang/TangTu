import { router } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { Touchable } from '@/components/Touchable';
import type { Db } from '@/db/db';
import { listWallets, restoreWallet } from '@/db/walletsRepository';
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

/**
 * Manage wallets (0.7.0, §4): the active wallets (main first) with their starting balance, Add wallet, the archived
 * ones with Restore, and the "count moves" preference. A row opens the wallet's editor.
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
    w.balance_since
      ? t('wallet.startText', { amount: formatMoney(w.start_balance, 'IDR'), date: formatDayMonthYear(new Date(w.balance_since), lang) })
      : t('wallet.startText.unset');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + spacing.xl }}>
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {active.map((w) => (
        <Touchable
          key={w.id}
          onPress={() => router.push({ pathname: '/wallet/edit', params: { id: w.id } })}
          accessibilityRole="button"
          accessibilityLabel={`${walletName(w, translator)}, ${startText(w)}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: pressed ? c.track : c.surface,
            boxShadow: theme.shadow,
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
          <Icon name="chevron-forward" size={18} color={c.textMuted} />
        </Touchable>
      ))}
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
