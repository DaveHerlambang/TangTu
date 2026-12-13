import type { Ref } from 'react';
import { View, type HostInstance, type TextProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { brandLogo } from '@/brands/logos';
import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { BRAND } from '@/constants/brand';
import { useT } from '@/i18n';
import type { Language } from '@/i18n/core';
import { MONTHS_SHORT, formatDayMonthYear, formatMonthYear } from '@/i18n/dates';
import { fonts } from '@/theme/themes';
import type { ShareMember, ShareWithMembers } from '@/types/models';
import { formatMoney } from '@/utils/money';
import { CARD_COLORS, CARD_RECENT_MONTHS, bandColor, bandTile, groupCard, memberCard } from '@/utils/shareCard';
import { formatMonthSpan, monogram, shareLogo } from '@/utils/shares';

/** The card is drawn at this width (or narrower, on a small phone) and captured at the screen's pixel density. */
export const CARD_WIDTH = 360;
const PAD = 22;

/** Card text: a fixed size, not scaled by the phone's font size, so the picture always lays out the same. */
function T({ size, weight = 'bold', color = CARD_COLORS.text, style, ...rest }: TextProps & { size: number; weight?: keyof typeof fonts; color?: string }) {
  return (
    <AppText
      {...rest}
      allowFontScaling={false}
      style={[{ fontFamily: fonts[weight], fontSize: size, lineHeight: Math.round(size * 1.28), color }, style]}
    />
  );
}

/** The service's logo on its tile, or the name's first letter on white (the band's colour). */
function Tile({ name, logo, band }: { name: string; logo: string | null; band: string }) {
  const brand = brandLogo(shareLogo(logo));
  return (
    <View
      style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: brand ? bandTile(brand.hex) : CARD_COLORS.body }}
    >
      {brand ? (
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path d={brand.path} fill={brand.hex} />
        </Svg>
      ) : (
        <T size={20} weight="extrabold" color={band}>
          {monogram(name)}
        </T>
      )}
    </View>
  );
}

const onBandSoft = 'rgba(255, 255, 255, 0.9)';

function Footer({ left }: { left: string }) {
  return (
    <View
      style={{
        marginHorizontal: PAD,
        marginTop: 16,
        paddingTop: 12,
        paddingBottom: 16,
        borderTopWidth: 1,
        borderTopColor: CARD_COLORS.line,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <T size={11.5} color={CARD_COLORS.muted} style={{ flex: 1 }} numberOfLines={1}>
        {left}
      </T>
      <T size={11.5} weight="extrabold" style={{ letterSpacing: 0.5 }}>
        {BRAND.name}
      </T>
    </View>
  );
}

interface CardProps {
  share: ShareWithMembers;
  now: Date;
  width: number;
  /** The view that is captured as the picture. */
  viewRef?: Ref<HostInstance>;
}

const monthKeyLabel = (key: string, lang: Language) => formatMonthYear(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, lang);

/**
 * The card for the whole group (0.12.0, §4; the owner's option C): a band in the service's colour with the month,
 * the name, the price and what is still to collect, then every member with their months and amount, or "Paid".
 * Calm words, never red. Always the same light look, whatever the app's theme: it is a picture for other people.
 */
export function GroupBillCard({ share, now, width, viewRef }: CardProps) {
  const { t, lang } = useT();
  const card = groupCard(share, now);
  const band = bandColor(share.logo, share.name);
  const money = (n: number) => formatMoney(n, 'IDR');
  return (
    <View ref={viewRef} collapsable={false} style={{ width, backgroundColor: CARD_COLORS.body }}>
      <View style={{ backgroundColor: band, padding: PAD, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Tile name={share.name} logo={share.logo} band={band} />
          <View style={{ backgroundColor: 'rgba(255, 255, 255, 0.18)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12 }}>
            <T size={12.5} weight="extrabold" color={CARD_COLORS.onBand}>
              {monthKeyLabel(card.month, lang)}
            </T>
          </View>
        </View>
        <View style={{ gap: 2 }}>
          <T size={24} weight="extrabold" color={CARD_COLORS.onBand} numberOfLines={2}>
            {share.name}
          </T>
          <T size={13} color={onBandSoft}>
            {t('shareCard.priceLine', { price: money(share.price), day: String(share.billing_day) })}
          </T>
        </View>
        <View>
          <T size={12.5} color={onBandSoft}>
            {t('shareCard.toCollect')}
          </T>
          <T size={32} weight="extrabold" color={CARD_COLORS.onBand}>
            {money(card.owed)}
          </T>
        </View>
      </View>

      <View style={{ paddingHorizontal: PAD, paddingTop: 14 }}>
        {card.rows.length === 0 ? (
          <T size={13} weight="semibold" color={CARD_COLORS.muted}>
            {t('shares.members.none')}
          </T>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: CARD_COLORS.line }}>
              {[t('shareCard.col.name'), t('shareCard.col.months'), t('shareCard.col.amount')].map((label, i) => (
                <T
                  key={label}
                  size={11}
                  weight="extrabold"
                  color={CARD_COLORS.muted}
                  style={{ flex: 1, textAlign: i === 2 ? 'right' : 'left', textTransform: 'uppercase', letterSpacing: 0.6 }}
                >
                  {label}
                </T>
              ))}
            </View>
            {card.rows.map((row, i) => (
              <View
                key={row.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingVertical: 10,
                  borderBottomWidth: i < card.rows.length - 1 ? 1 : 0,
                  borderBottomColor: CARD_COLORS.track,
                }}
              >
                <T size={15} weight="extrabold" style={{ flex: 1 }} numberOfLines={1}>
                  {row.name}
                </T>
                <T size={13} weight="semibold" color={CARD_COLORS.muted} style={{ flex: 1 }}>
                  {row.state === 'owes'
                    ? formatMonthSpan(row.owed, lang)
                    : row.state === 'paid' && row.paidThrough
                      ? t('shareCard.upTo', { month: formatMonthSpan([row.paidThrough], lang) })
                      : t('shareCard.from', { month: formatMonthSpan([row.firstMonth], lang) })}
                </T>
                {row.state === 'owes' ? (
                  <T size={15} weight="extrabold" style={{ flex: 1, textAlign: 'right' }} numberOfLines={1}>
                    {money(row.owedAmount)}
                  </T>
                ) : row.state === 'paid' ? (
                  <T size={14} weight="extrabold" color={CARD_COLORS.paid} style={{ flex: 1, textAlign: 'right' }}>
                    {t('shareCard.paid')}
                  </T>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
              </View>
            ))}
          </>
        )}
      </View>

      <Footer
        left={card.sameRate !== null ? t('shareCard.perPerson', { amount: money(card.sameRate) }) : t('shareCard.asOf', { date: formatDayMonthYear(now, lang) })}
      />
    </View>
  );
}

/**
 * The card for one member (0.12.0, §4; option C): the band says the service, who it is for and what they owe,
 * then their latest months (a tick when paid, an open ring when not: never red), the next bill and the date.
 */
export function MemberBillCard({ share, member, now, width, viewRef }: CardProps & { member: ShareMember }) {
  const { t, tp, lang } = useT();
  const card = memberCard(share, member, now);
  const band = bandColor(share.logo, share.name);
  const money = (n: number) => formatMoney(n, 'IDR');
  const short = (key: string) => MONTHS_SHORT[lang][Number(key.slice(5)) - 1];
  const paid = card.recent.filter((r) => r.paid).map((r) => short(r.month));
  const open = card.recent.filter((r) => !r.paid).map((r) => short(r.month));

  const line =
    card.owed.length > 0
      ? t('shareCard.owedLine', { months: tp('count.months', card.owed.length), span: formatMonthSpan(card.owed, lang) })
      : card.paidThrough
        ? t('shareCard.paidUpTo', { month: formatMonthSpan([card.paidThrough], lang) })
        : card.nextBill
          ? t('shareCard.firstBill', { date: formatDayMonthYear(card.nextBill, lang) })
          : '';
  const big = card.owed.length > 0 ? money(card.owedAmount) : card.paidThrough ? t('shareCard.allPaid') : money(card.rate);
  const legend = [paid.length > 0 ? t('shareCard.legend.paid', { months: paid.join(', ') }) : null, open.length > 0 ? t('shareCard.legend.open', { months: open.join(', ') }) : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View ref={viewRef} collapsable={false} style={{ width, backgroundColor: CARD_COLORS.body }}>
      <View style={{ backgroundColor: band, padding: PAD, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Tile name={share.name} logo={share.logo} band={band} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={13} color={onBandSoft} numberOfLines={1}>
              {share.name}
            </T>
            <T size={20} weight="extrabold" color={CARD_COLORS.onBand} numberOfLines={1}>
              {t('shareCard.for', { name: member.name })}
            </T>
          </View>
        </View>
        <View>
          {line ? (
            <T size={12.5} color={onBandSoft}>
              {line}
            </T>
          ) : null}
          <T size={36} weight="extrabold" color={CARD_COLORS.onBand}>
            {big}
          </T>
        </View>
      </View>

      <View style={{ paddingHorizontal: PAD, paddingTop: 20, gap: 12 }}>
        {card.recent.length > 0 ? (
          <>
            <T size={11} weight="extrabold" color={CARD_COLORS.muted} style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
              {t('shareCard.recent', { months: tp('count.months', card.recent.length) })}
            </T>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {card.recent.map((r) => (
                <View key={r.month} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                  {r.paid ? (
                    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: CARD_COLORS.paidFill, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="checkmark" size={18} color={CARD_COLORS.paidInk} />
                    </View>
                  ) : (
                    <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: CARD_COLORS.openRing }} />
                  )}
                  <T size={12.5} weight={r.paid ? 'bold' : 'extrabold'} color={r.paid ? CARD_COLORS.muted : CARD_COLORS.text}>
                    {short(r.month)}
                  </T>
                </View>
              ))}
              {/* Fewer than five months: the circles keep their place from the left. */}
              {Array.from({ length: Math.max(0, CARD_RECENT_MONTHS - card.recent.length) }, (_, i) => (
                <View key={`pad-${i}`} style={{ flex: 1 }} />
              ))}
            </View>
            <T size={12.5} weight="semibold" color={CARD_COLORS.muted}>
              {legend}
            </T>
          </>
        ) : null}
        <T size={12.5} weight="semibold" color={CARD_COLORS.muted}>
          {t('shareCard.rate', { amount: money(card.rate) })}
        </T>
        {card.nextBill ? (
          <View style={{ backgroundColor: CARD_COLORS.track, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <T size={13} weight="semibold" color={CARD_COLORS.muted}>
              {t('shareCard.nextBill')}
            </T>
            <T size={13} weight="extrabold">
              {formatDayMonthYear(card.nextBill, lang)}
            </T>
          </View>
        ) : null}
      </View>

      <Footer left={t('shareCard.asOf', { date: formatDayMonthYear(now, lang) })} />
    </View>
  );
}
