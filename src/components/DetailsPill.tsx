import { router } from 'expo-router';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { Touchable } from '@/components/Touchable';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';

/**
 * "Details ›" on the Home summary (phone and wide), opening Charts. 44 high since 0.14.2 (audit T1), like the eye
 * and the wallet pill beside it; pressed = the fill one step darker, like `IconButton`.
 */
export function DetailsPill() {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t } = useT();
  return (
    <Touchable
      onPress={() => router.navigate('/charts')}
      accessibilityRole="button"
      style={({ pressed, hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        minHeight: 44,
        paddingLeft: spacing.md,
        paddingRight: spacing.sm + 2,
        borderRadius: radius.pill,
        backgroundColor: pressed || hovered ? c.border : c.track,
      })}
    >
      <AppText variant="label" style={{ color: c.primaryText }}>
        {t('home.details')}
      </AppText>
      <Icon name="chevron-forward" size={14} color={c.primaryText} />
    </Touchable>
  );
}
