import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { ShareBadge } from '@/components/ShareBadge';
import { Touchable } from '@/components/Touchable';
import { useT } from '@/i18n';
import { WEEKDAYS_NARROW, formatWeekdayDayMonth } from '@/i18n/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, spacing } from '@/theme/themes';
import { dayDate, splitDay, type Due } from '@/utils/bills';

/**
 * Every day is a square tile (owner, 0.14.1: tall tiles looked bad). Half the gap between tiles, around each tile.
 * The number row is the spec's smallest text; the logo takes all the tile leaves under it (the ring 3, the padding 3,
 * the row 13, 1 to spare), 16 to 28: about 22 on a 360-wide phone.
 */
const GAP = 1.5;
const NUMBER_ROW = 13;
const logoFor = (tile: number) => Math.max(16, Math.min(28, Math.floor(tile - 20)));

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
 * (today in `primaryText`, bold, since 0.14.1; it was a pill), the logo of its first bill (unpaid ones first) with "+N" at the logo's top right when
 * more are due, a small dot when one is late, and dims when everything due that day is paid. Every day is a soft tile
 * (0.14.1), the selected one a step darker with a ring. Tapping a day selects it; the screen lists that day's bills underneath.
 */
export function BillCalendar({ from, to, dues, today, selected, onSelect }: BillCalendarProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t, tp, lang } = useT();
  const cells = useMemo(() => periodGrid(from, to), [from, to]);
  // The tile's side, known once the grid is laid out (a 360-wide phone: about 41, so the logo is 18).
  const [gridWidth, setGridWidth] = useState(0);
  const LOGO = logoFor(gridWidth / 7 - GAP * 2);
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
        {cells.map((day, i) => {
          if (day === null) return <View key={`pad-${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />;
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
            <View key={day} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: GAP }}>
              <Touchable
                onPress={() => onSelect(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={label}
                style={({ pressed }) => ({
                  flex: 1,
                  borderRadius: radius.sm,
                  paddingTop: 2,
                  paddingHorizontal: 2,
                  paddingBottom: 1,
                  borderWidth: 1.5,
                  borderColor: on ? c.primaryText : 'transparent',
                  // Every day is a soft tile, so the grid reads on every screen (owner, 0.14.1: on an iPhone the days ran
                  // together); pressed and selected go one step darker, and the selected one also gets the ring.
                  backgroundColor: pressed || on ? c.border : c.track,
                })}
              >
                {/* Two fixed rows, so the number and the logo can never meet: the number and the late dot on top, the logo
                    centred in the space under it. Today is its number in `primaryText`, bold: no pill (owner, 0.14.1: the
                    logo gets the room, and the selected day already has its ring). */}
                <View style={{ height: NUMBER_ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText
                    variant="caption"
                    tone={list.length > 0 ? 'default' : 'muted'}
                    maxFontSizeMultiplier={1}
                    style={[
                      {
                        paddingLeft: 2,
                        fontFamily: isToday || list.length > 0 ? fonts.extrabold : fonts.semibold,
                        fontSize: 12,
                        lineHeight: NUMBER_ROW,
                      },
                      isToday ? { color: c.primaryText } : null,
                    ]}
                  >
                    {String(dayNumber)}
                  </AppText>
                  {late ? <View style={{ width: 6, height: 6, borderRadius: 3, marginRight: 1, backgroundColor: c.primaryText }} /> : null}
                </View>
                {first ? (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: LOGO, height: LOGO }}>
                      <View style={{ opacity: allPaid ? 0.45 : 1 }}>
                        <ShareBadge name={first.bill.name} logo={first.bill.logo} size={LOGO} />
                      </View>
                      {list.length > 1 ? (
                        <View
                          style={{
                            position: 'absolute',
                            top: -4,
                            right: -8,
                            paddingHorizontal: 4,
                            minWidth: 18,
                            height: 16,
                            borderRadius: radius.pill,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: c.text,
                            borderWidth: 1.5,
                            borderColor: on ? c.border : c.track,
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
