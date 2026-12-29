import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Touchable } from '@/components/Touchable';
import { useT } from '@/i18n';
import { formatTime } from '@/i18n/dates';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { radius, spacing, type Theme } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import type { TransactionWithCategory } from '@/types/models';
import { categoryName } from '@/utils/categoryNames';
import { formatMoney } from '@/utils/money';

interface TransactionRowProps {
  item: TransactionWithCategory;
  onPress: () => void;
  onLongPress: () => void;
  /** The wallet's name, shown in "All wallets" (0.7.0). */
  walletLabel?: string;
  /**
   * The swipe actions, offered to screen readers as the row's actions (0.14.1, audit I13: a swipe can't be done with
   * VoiceOver or TalkBack, and the long-press sheet was the only way in).
   */
  actions?: readonly { key: string; label: string; onPress: () => void }[];
}

/**
 * One transaction (§4): badge · headline (the note if there is one — "subject first" — else the category) · time · amount.
 * A refund (0.15.0) shows "+" and says "Refund": money back that lowers its category's spending, not income.
 */
export function TransactionRow({ item, onPress, onLongPress, walletLabel, actions = [] }: TransactionRowProps) {
  const styles = useThemedStyles(makeStyles);
  const { t, lang } = useT();
  const name = categoryName(item.category, lang);
  const time = formatTime(new Date(item.occurred_at));
  const plus = item.kind === 'INCOME' || item.refund === true;
  const amount = plus ? `+${formatMoney(item.amount, item.currency)}` : formatMoney(item.amount, item.currency);
  const headline = item.note || name;
  const sub = [item.refund ? t('tx.row.refund') : null, item.note ? name : null, walletLabel ?? null, time].filter(Boolean).join(' · ');
  return (
    <Touchable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${headline}, ${amount}, ${sub}`}
      accessibilityHint={t('home.row.actions')}
      accessibilityActions={actions.map((a) => ({ name: a.key, label: a.label }))}
      onAccessibilityAction={(e) => actions.find((a) => a.key === e.nativeEvent.actionName)?.onPress()}
      style={({ pressed }) => [styles.row, pressScale(pressed, 'card')]}
    >
      <CategoryBadge icon={item.category.icon} tint={item.category.tint} />
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="body" numberOfLines={1}>
          {headline}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {sub}
        </AppText>
      </View>
      <AppText
        variant="heading"
        tone={plus ? 'success' : 'default'}
        numberOfLines={1}
        style={{ flexShrink: 0, maxWidth: '45%' }}
        adjustsFontSizeToFit
      >
        {amount}
      </AppText>
    </Touchable>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 60,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      boxShadow: t.shadow,
    },
  });
