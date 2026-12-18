import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { useT } from '@/i18n';
import { formatTime } from '@/i18n/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import type { Id, Move } from '@/types/models';
import { formatMoney } from '@/utils/money';

interface MoveRowProps {
  move: Move;
  /** The wallet the list shows; null = every wallet. */
  walletId: Id | null;
  nameOf: (id: Id) => string;
  onPress: () => void;
  onLongPress?: () => void;
}

/**
 * A move between wallets in a list (0.7.0): in one wallet's list, "Moved to Tabungan −Rp…" or "Moved from Main
 * wallet +Rp…"; in All wallets, "Main wallet → Tabungan" in a quiet colour (it isn't spending or income there).
 */
export function MoveRow({ move, walletId, nameOf, onPress, onLongPress }: MoveRowProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t } = useT();
  const tint = theme.tints.sky;
  const out = walletId !== null && move.from_wallet_id === walletId;
  const into = walletId !== null && move.to_wallet_id === walletId;
  const route = `${nameOf(move.from_wallet_id)} → ${nameOf(move.to_wallet_id)}`;
  const headline = out ? t('move.row.to', { name: nameOf(move.to_wallet_id) }) : into ? t('move.row.from', { name: nameOf(move.from_wallet_id) }) : move.note || route;
  const time = formatTime(new Date(move.occurred_at));
  const sub = walletId === null ? (move.note ? `${route} · ${time}` : time) : move.note ? `${move.note} · ${time}` : time;
  const amount = (out ? '−' : into ? '+' : '') + formatMoney(move.amount, 'IDR');
  return (
    <Touchable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${headline}, ${amount}, ${sub}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 60,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.lg,
        backgroundColor: c.surface,
        boxShadow: theme.shadow,
        ...pressScale(pressed, 'card'),
      })}
    >
      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tint.fill }}>
        <Icon name="swap-vertical-outline" size={20} color={tint.ink} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="body" numberOfLines={1}>
          {headline}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {sub}
        </AppText>
      </View>
      <AppText variant="heading" tone={into ? 'success' : out ? 'default' : 'muted'} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 0, maxWidth: '45%' }}>
        {amount}
      </AppText>
    </Touchable>
  );
}
