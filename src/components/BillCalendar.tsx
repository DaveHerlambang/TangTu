import { useMemo } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ShareBadge } from '@/components/ShareBadge';
import { Touchable } from '@/components/Touchable';
import { useT } from '@/i18n';
import { WEEKDAYS_NARROW, formatWeekdayDayMonth } from '@/i18n/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, spacing } from '@/theme/themes';
import { dayDate, splitDay, type Due } from '@/utils/bills';

/** Room for the number row, a gap and the logo, with the ring around them (owner, 0.14.0: they touched at 62). */
const CELL_HEIGHT = 68;
const LOGO = 24;
const NUMBER_ROW = 18;

interface BillCalendarProps {
  /** The period's first and last day ("YYYY-MM-DD"). */
  from: string;
  to: string;
  /** The period's due days (`duesBetween`): by day, unpaid first. */
  dues: readonly Due[];
  today: string;
  selected: string;
  onSelect: (day: string) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const keyOfDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The period's days in Monday-first weeks, padded with nulls to whole weeks. */
function periodGrid(from: string, to: string): (string | null)[] {
  const first = dayDate(from);
  const cells: (string | null)[] = Array.from({ length: (first.getDay() + 6) % 7 }, () => null);
  for (let d = first; keyOfDate(d) <= to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) cells.push(keyOfDate(d));
  while (cells.length % 7) cells.push(null);
  return cells;
}

/**
 * The bill calendar (0.14.0, owner's option A, §4): the user's period in weeks. Each day shows its number top left
 * (today in a small pill that hugs it), the logo of its first bill (unpaid ones first) with "+N" at the logo's top right when
 * more are due, a small dot when one is late, and dims when everything due that day is paid. The selected day is a
 * soft tile with a ring. Tapping a day selects it; the screen lists that day's bills underneath.
 */
export function BillCalendar({ from, to, dues, today, selected, onSelect }: BillCalendarProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t, tp, lang } = useT();
  const cells = useMemo(() => periodGrid(from, to), [from, to]);
  const byDay = useMemo(() => {
    const map = new Map<string, Due[]>();
    for (const d of dues) map.set(d.day, [...(map.get(d.day) ?? []), d]);
    return map;
  }, [dues]);

  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: spacing.xs }}>
        {WEEKDAYS_NARROW[lang].map((d, i) => (
          <AppText key={i} variant="caption" tone="muted" style={{ flex: 1, textAlign: 'center' }}>
            {d}
          </AppText>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((day, i) => {
          if (day === null) return <View key={`pad-${i}`} style={{ width: `${100 / 7}%`, height: CELL_HEIGHT }} />;
          const list = byDay.get(day) ?? [];
          const open = list.filter((d) => d.payment === null).length;
          const late = list.some((d) => d.state === 'late');
          const allPaid = list.length > 0 && open === 0;
          const isToday = day === today;
          const on = day === selected;
          const first = list[0] ?? null;
          const [, , dayNumber] = splitDay(day);
          const label = [
            formatWeekdayDayMonth(dayDate(day), lang),
            isToday ? t('bills.calendar.today') : null,
            list.length > 0 ? tp('count.bills', list.length) : null,
            open > 0 ? t('bills.calendar.open', { count: String(open) }) : null,
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <View key={day} style={{ width: `${100 / 7}%`, height: CELL_HEIGHT, padding: 2 }}>
              <Touchable
                onPress={() => onSelect(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={label}
                style={({ pressed }) => ({
                  flex: 1,
                  borderRadius: radius.sm,
                  paddingTop: 4,
                  paddingHorizontal: 3,
                  paddingBottom: 5,
                  borderWidth: 1.5,
                  borderColor: on ? c.primaryText : 'transparent',
                  backgroundColor: pressed || on ? c.track : 'transparent',
                })}
              >
                {/* Two fixed rows, so the number and the logo can never meet: the number (today as a pill that hugs it)
                    and the late dot on top, the logo centred in the space under it. */}
                <View style={{ height: NUMBER_ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View
                    style={{
                      height: NUMBER_ROW,
                      minWidth: NUMBER_ROW,
                      paddingHorizontal: isToday ? 5 : 2,
                      borderRadius: NUMBER_ROW / 2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isToday ? c.primary : 'transparent',
                    }}
                  >
                    <AppText
                      variant="caption"
                      tone={isToday ? 'onPrimary' : list.length > 0 ? 'default' : 'muted'}
                      style={{ fontFamily: isToday || list.length > 0 ? fonts.extrabold : fonts.semibold, lineHeight: NUMBER_ROW }}
                    >
                      {String(dayNumber)}
                    </AppText>
                  </View>
                  {late ? <View style={{ width: 6, height: 6, borderRadius: 3, marginRight: 1, backgroundColor: c.primaryText }} /> : null}
                </View>
                {first ? (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 4 }}>
                    <View style={{ width: LOGO, height: LOGO }}>
                      <View style={{ opacity: allPaid ? 0.45 : 1 }}>
                        <ShareBadge name={first.bill.name} logo={first.bill.logo} size={LOGO} />
                      </View>
                      {list.length > 1 ? (
                        <View
                          style={{
                            position: 'absolute',
                            top: -6,
                            right: -10,
                            paddingHorizontal: 4,
                            minWidth: 18,
                            height: 16,
                            borderRadius: radius.pill,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: c.text,
                            borderWidth: 1.5,
                            borderColor: on ? c.track : c.surface,
                          }}
                        >
                          <AppText variant="caption" style={{ color: c.surface, fontFamily: fonts.bold, fontSize: 11, lineHeight: 13 }}>
                            {t('bills.calendar.more', { count: String(list.length - 1) })}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </Touchable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
