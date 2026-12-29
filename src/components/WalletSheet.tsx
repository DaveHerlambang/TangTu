import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { useAmounts } from '@/hooks/useAmounts';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import type { Id, Wallet } from '@/types/models';
import { walletAmountText } from '@/utils/cardText';
import { owedFromBalance } from '@/utils/creditCard';
import { formatMoney, maskMoney } from '@/utils/money';
import { walletName } from '@/utils/walletNames';

export type WalletChoice = Id | 'all';

interface WalletSheetProps {
  title: string;
  wallets: readonly Wallet[];
  balances: ReadonlyMap<Id, number>;
  /** What carries the check. */
  selected: WalletChoice | null;
  onPick: (choice: WalletChoice) => void;
  onClose: () => void;
  /** Adds "All wallets" at the bottom (the switcher), with the total of every balance. */
  all?: { total: number };
  /** A wallet that can't be picked here (a move's other side). */
  exclude?: Id | null;
  /** Leaves the credit cards out (0.15.0: a move's "from", money coming in). */
  noCards?: boolean;
  /** The old debt still on each card (0.15.0), so a card reads what it owes. */
  oldDebt?: ReadonlyMap<Id, number>;
  /** Which balances the open eye shows: only the shown wallet's, unless "All wallets" is shown (owner). */
  reveals: (choice: WalletChoice) => boolean;
  /** "Add wallet" and "Manage wallets" under the list (the switcher). */
  actions?: { onAdd: () => void; onManage: () => void };
}

/**
 * Choosing a wallet (0.7.0, §4): a sheet with the wallets in a vertical list (main first, then the user's order),
 * each with its balance, and "All wallets" at the bottom when asked for. Scrolls when there are many: ten wallets
 * read as easily as two (owner: no sideways scrolling).
 */
export function WalletSheet({
  title,
  wallets,
  balances,
  selected,
  onPick,
  onClose,
  all,
  exclude,
  noCards = false,
  oldDebt,
  reveals,
  actions,
}: WalletSheetProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t } = translator;
  const { visible } = useAmounts();
  const shown = (amount: number, choice: WalletChoice) => (visible && reveals(choice) ? formatMoney(amount, 'IDR') : maskMoney(amount, 'IDR'));
  const amountOf = (w: Wallet) => {
    const balance = balances.get(w.id) ?? 0;
    return walletAmountText(w, balance, owedFromBalance(balance, oldDebt?.get(w.id) ?? 0), (n) => shown(n, w.id), translator);
  };

  const row = (key: string, choice: WalletChoice, name: string, badge: React.ReactNode, amountLine: string) => {
    const on = selected === choice;
    return (
      <Touchable
        key={key}
        onPress={() => onPick(choice)}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={name}
        style={({ pressed, hovered }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          minHeight: 56,
          paddingHorizontal: spacing.sm,
          borderRadius: radius.md,
          backgroundColor: on || pressed || hovered ? c.track : 'transparent',
        })}
      >
        {badge}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="heading" numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {amountLine}
          </AppText>
        </View>
        {on ? <Icon name="checkmark" size={20} color={c.primaryText} /> : null}
      </Touchable>
    );
  };

  return (
    <BottomSheet visible onClose={onClose}>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="title" accessibilityRole="header" style={{ marginBottom: spacing.xs }}>
          {title}
        </AppText>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 2 }} accessibilityRole="radiogroup">
          {wallets
            .filter((w) => w.id !== exclude && !(noCards && w.kind === 'card'))
            .map((w) => row(w.id, w.id, walletName(w, translator), <CategoryBadge icon={w.icon} tint={w.tint} />, amountOf(w)))}
          {all ? (
            <>
              <View style={{ height: 1, marginVertical: spacing.xs, backgroundColor: c.border }} />
              {row(
                'all',
                'all',
                t('wallet.all'),
                <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.track }}>
                  <Icon name="layers-outline" size={20} color={c.text} />
                </View>,
                shown(all.total, 'all'),
              )}
            </>
          ) : null}
        </ScrollView>
        {actions ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <Button label={t('wallet.add')} icon="add" size="sm" style={{ flex: 1 }} onPress={actions.onAdd} />
            <Button label={t('wallet.manage')} kind="soft" size="sm" style={{ flex: 1 }} onPress={actions.onManage} />
          </View>
        ) : null}
      </View>
    </BottomSheet>
  );
}
