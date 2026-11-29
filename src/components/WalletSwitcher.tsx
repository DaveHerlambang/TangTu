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
import { spacing } from '@/theme/themes';

/**
 * Which wallet Home and Charts show (0.7.0, §4): its badge and name with a chevron, above the period. Tapping it
 * opens the wallet sheet: every wallet, "All wallets" at the bottom, Add and Manage.
 */
export function WalletSwitcher({ wallets }: { wallets: WalletsState }) {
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
        hitSlop={6}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', opacity: pressed ? 0.7 : 1 })}
      >
        {wallets.current && !wallets.isAll ? (
          <CategoryBadge icon={wallets.current.icon} tint={wallets.current.tint} size={22} />
        ) : (
          <View style={{ width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: c.track }}>
            <Icon name="layers-outline" size={13} color={c.text} />
          </View>
        )}
        <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1, maxWidth: 220 }}>
          {label}
        </AppText>
        <Icon name="chevron-down" size={14} color={c.text} />
      </Touchable>
      {open && (
        <WalletSheet
          title={t('wallet.choose')}
          wallets={wallets.wallets}
          balances={wallets.balances}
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

/** Space a header row leaves between the switcher and the period below it. */
export const SWITCHER_GAP = spacing.xs;
