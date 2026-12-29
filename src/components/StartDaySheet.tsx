import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Touchable } from '@/components/Touchable';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { formatPeriodStarts } from '@/utils/format';
import { hapticTick } from '@/utils/haptics';

/** 31 is stored for "the last day of the month": no month has more, so it always clamps to the final day (§3). */
export const LAST_DAY = 31;
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const COLUMNS = 7;

/**
 * Pick the day a period starts on (§3): a 7-column grid of 1–31 and, below it, "Last day of the month" (0.7.3,
 * for pay on the last day: 31 Oct starts November, 30 Nov starts December), which is the same choice as 31. The grid
 * stopped at 30 before 0.15.0, so 30 was taken for the end of the month. Real dates instead of rules: the button lists the next start days in the theme's colour, and Settings shows the period the choice gives.
 */
export function StartDaySheet({ value, onPick, onClose }: { value: number; onPick: (day: number) => void; onClose: () => void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t, lang } = useT();
  const last = value === LAST_DAY;
  const dates = t('settings.startDay.lastDates', { dates: formatPeriodStarts(new Date(), LAST_DAY, lang) });

  return (
    <BottomSheet visible onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <View>
          <AppText variant="title" accessibilityRole="header">{t('settings.startDay')}</AppText>
          <AppText variant="caption" tone="muted">
            {t('settings.startDay.sheetHint')}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm }}>
          {DAYS.map((day) => {
            const selected = day === value;
            return (
              <View key={day} style={{ width: `${100 / COLUMNS}%`, alignItems: 'center' }}>
                <Touchable
                  onPress={() => {
                    hapticTick();
                    onPick(day);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={day === LAST_DAY ? t('settings.startDay.last') : t('settings.startDay.value', { day })}
                  style={({ pressed, hovered }) => ({
                    width: 40,
                    height: 40,
                    borderRadius: radius.pill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? c.primary : pressed || hovered ? c.track : 'transparent',
                  })}
                >
                  <AppText variant="label" tone={selected ? 'onPrimary' : 'default'}>
                    {day}
                  </AppText>
                </Touchable>
              </View>
            );
          })}
        </View>
        <AppText variant="caption" tone="muted">
          {t('settings.startDay.shortNote')}
        </AppText>
        <Touchable
          onPress={() => {
            hapticTick();
            onPick(LAST_DAY);
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: last }}
          accessibilityLabel={`${t('settings.startDay.last')}. ${dates}`}
          style={({ pressed, hovered }) => ({
            minHeight: 56,
            borderRadius: radius.lg,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.lg,
            backgroundColor: last ? c.primary : pressed || hovered ? c.track : c.surface,
            borderWidth: 1,
            borderColor: last ? c.primary : c.border,
          })}
        >
          <AppText variant="label" tone={last ? 'onPrimary' : 'default'}>
            {t('settings.startDay.last')}
          </AppText>
          <AppText variant="caption" style={{ color: last ? c.onPrimary : c.primaryText }}>
            {dates}
          </AppText>
        </Touchable>
      </View>
    </BottomSheet>
  );
}
