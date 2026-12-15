import { View } from 'react-native';

import { Card } from '@/components/Card';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/themes';

interface LoadingCardsProps {
  count?: number;
  /** Each card's height, about that of what it stands in for. */
  height?: number;
}

/**
 * What a screen shows while its first read is on the way (0.14.1, audit I9: it was an empty screen, or zeros on Home):
 * plain cards with two `track` bars. Still, no shimmer (§1: calm). Screen readers hear "Loading" once.
 */
export function LoadingCards({ count = 2, height = 96 }: LoadingCardsProps) {
  const { theme } = useTheme();
  const { t } = useT();
  const bar = { height: 12, borderRadius: 6, backgroundColor: theme.colors.track };
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={{ gap: spacing.md }}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} style={{ height, justifyContent: 'center', gap: spacing.sm }}>
          <View style={[bar, { width: '38%' }]} />
          <View style={[bar, { width: '72%' }]} />
        </Card>
      ))}
    </View>
  );
}
