import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { WalletSheet } from '@/components/WalletSheet';
import type { WalletsState } from '@/hooks/useWallets';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

/**
 * Which wallet Home and Charts show (§4): a pill with its badge, name and a chevron — on Home at the top of the
 * summary card, next to the balance it owns; on Charts under the period (0.7.1, owner's option B: a small line
 * above the period was too small, and a big one would have pushed the period aside). Tapping it opens the wallet
 * sheet: every wallet, "All wallets" at the bottom, Add and Manage.
 */
export function WalletSwitcher({ wallets, stretch = false }: { wallets: WalletsState; /** Fill the row (in the card). */ stretch?: boolean }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const label = wallets.isAll ? t('wallet.all') : wallets.current ? wallets.name(wallets.current) : t('wallet.main');

  return (
    <>
      <Touchable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('wallet.switch', { name: label })}
        style={({ pressed, hovered }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: 44,
          paddingLeft: 6,
          paddingRight: spacing.md,
          borderRadius: radius.pill,
          backgroundColor: pressed || hovered ? c.border : c.track,
          ...(stretch ? { flex: 1, minWidth: 0 } : { alignSelf: 'flex-start', maxWidth: '100%' }),
        })}
      >
        {wallets.current && !wallets.isAll ? (
          <CategoryBadge icon={wallets.current.icon} tint={wallets.current.tint} size={32} />
        ) : (
          <View
            style={{ width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}
          >
            <Icon name="layers-outline" size={17} color={c.text} />
          </View>
        )}
        <AppText variant="heading" numberOfLines={1} style={{ flexShrink: 1, flexGrow: stretch ? 1 : 0 }}>
          {label}
        </AppText>
        <Icon name="chevron-down" size={16} color={c.textMuted} />
      </Touchable>
      {open && (
        <WalletSheet
          title={t('wallet.choose')}
          wallets={wallets.wallets}
          balances={wallets.balances}
          oldDebt={wallets.oldDebt}
          selected={wallets.isAll ? 'all' : (wallets.current?.id ?? null)}
          all={{ total: wallets.total }}
          reveals={(choice) => wallets.isAll || choice === wallets.current?.id}
          onClose={() => setOpen(false)}
          onPick={(choice) => {
            wallets.select(choice);
            setOpen(false);
          }}
          actions={{
            onAdd: () => {
              setOpen(false);
              router.push('/wallet/edit');
            },
            onManage: () => {
              setOpen(false);
              router.push('/wallets');
            },
          }}
        />
      )}
    </>
  );
}
