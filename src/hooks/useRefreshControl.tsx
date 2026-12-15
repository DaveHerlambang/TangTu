import { useState } from 'react';
import { RefreshControl } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

/**
 * Pull to refresh for a list screen (§8.8), themed like Home's: pass the result as a ScrollView's `refreshControl`.
 * Added to Patungan and Tagihan in 0.14.1 (audit I15: only Home had it).
 */
export function useRefreshControl(reload: () => Promise<unknown>) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [refreshing, setRefreshing] = useState(false);
  return (
    <RefreshControl
      refreshing={refreshing}
      colors={[c.primaryText]}
      tintColor={c.primaryText}
      progressBackgroundColor={c.surface}
      onRefresh={async () => {
        setRefreshing(true);
        try {
          await reload();
        } finally {
          setRefreshing(false);
        }
      }}
    />
  );
}
