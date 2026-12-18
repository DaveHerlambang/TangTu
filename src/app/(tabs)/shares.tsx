import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddFab, FAB_CLEARANCE } from '@/components/AddFab';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { LoadingCards } from '@/components/LoadingCards';
import { ShareBadge } from '@/components/ShareBadge';
import { Touchable } from '@/components/Touchable';
import type { Db } from '@/db/db';
import { listShares } from '@/db/sharesRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { useRefreshControl } from '@/hooks/useRefreshControl';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { pressScale } from '@/theme/press';
import type { ShareWithMembers } from '@/types/models';
import { formatMoney } from '@/utils/money';
import { memberDues, shareTotals } from '@/utils/shares';

const MAX_CHIPS = 4;

/**
 * Patungan (0.11.0, §4): the shared subscriptions, each with who still owes, the total still to collect on top.
 * A card opens the subscription (its members and the Paid button). Ended ones sit at the bottom, quieter. Amounts
 * aren't hidden by the eye here, like Charts and the lists (§8.6).
 */
export default function SharesScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const { t, tp } = useT();
  const load = useCallback((db: Db) => listShares(db), []);
  const { data, error, reload } = useDbQuery(load);
  const refresh = useRefreshControl(reload);
  const fab = useHideOnScroll();
  // "Now" moves on with every read (focus, a write): dues are worked out against it.
  const now = useMemo(() => (data ? new Date() : new Date()), [data]);
  const active = useMemo(() => (data ?? []).filter((s) => s.ended_at === null), [data]);
  const ended = useMemo(() => (data ?? []).filter((s) => s.ended_at !== null), [data]);
  const owed = useMemo(() => active.reduce((sum, s) => sum + shareTotals(s, now).owed, 0), [active, now]);

  const create = () => router.push('/share/edit');

  const card = (s: ShareWithMembers) => {
    const totals = shareTotals(s, now);
    const owing = s.members.map((m) => ({ m, months: memberDues(s, m, now).owed.length })).filter((x) => x.months > 0);
    const current = s.members.filter((m) => memberDues(s, m, now).nextBill !== null || s.ended_at !== null).length;
    const isEnded = s.ended_at !== null;
    const status = totals.owed > 0 ? formatMoney(totals.owed, 'IDR') : t('shares.card.paidUp');
    return (
      <Touchable
        key={s.id}
        onPress={() => router.push({ pathname: '/share/[id]', params: { id: s.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${s.name}. ${totals.owed > 0 ? t('shares.card.owedLabel', { amount: status }) : status}`}
        style={({ pressed }) => pressScale(pressed, 'card')}
      >
        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <ShareBadge name={s.name} logo={s.logo} dimmed={isEnded} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="heading" numberOfLines={1}>
                {s.name}
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {isEnded ? t('shares.card.ended') : t('shares.card.meta', { day: String(s.billing_day), members: tp('count.members', current) })}
              </AppText>
            </View>
            {isEnded && totals.owed === 0 ? null : (
              <AppText variant="label" tone={totals.owed > 0 ? 'default' : 'muted'}>
                {status}
              </AppText>
            )}
          </View>
          {owing.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {owing.slice(0, MAX_CHIPS).map(({ m, months }) => (
                <View key={m.id} style={{ paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: c.track }}>
                  <AppText variant="caption">{t('shares.chip', { name: m.name, months: tp('count.months', months) })}</AppText>
                </View>
              ))}
              {owing.length > MAX_CHIPS ? (
                <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: c.track }}>
                  <AppText variant="caption">{t('shares.chip.more', { count: String(owing.length - MAX_CHIPS) })}</AppText>
                </View>
              ) : null}
            </View>
          ) : null}
        </Card>
      </Touchable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        refreshControl={refresh}
        onScroll={fab.onScroll}
        scrollEventThrottle={fab.scrollEventThrottle}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.md, paddingBottom: FAB_CLEARANCE, gap: spacing.md }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
          <View style={{ flexShrink: 1 }}>
            <AppText variant="caption" tone="muted">
              {t('shares.caption')}
            </AppText>
            <AppText variant="title" accessibilityRole="header">
              {t('tabs.shares')}
            </AppText>
            {active.length > 0 ? (
              <AppText variant="caption" tone="muted">
                {owed > 0 ? t('shares.toCollect', { amount: formatMoney(owed, 'IDR') }) : t('shares.allPaid')}
              </AppText>
            ) : null}
          </View>
        </View>

        {error ? <LoadError onRetry={() => void reload()} /> : data === undefined ? <LoadingCards /> : null}

        {data && data.length === 0 ? (
          <Card style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View
                style={{ width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.track }}
              >
                <Icon name="people-outline" size={20} color={c.text} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading">{t('shares.empty.title')}</AppText>
                <AppText variant="caption" tone="muted">
                  {t('shares.empty.body')}
                </AppText>
              </View>
            </View>
            <Button label={t('shares.empty.action')} icon="add" onPress={create} />
          </Card>
        ) : null}

        {active.map(card)}

        {ended.length > 0 ? (
          <>
            <AppText variant="label" tone="muted" accessibilityRole="header" style={{ marginTop: spacing.sm }}>
              {t('shares.ended')}
            </AppText>
            {ended.map(card)}
          </>
        ) : null}
      </ScrollView>
      {data && data.length > 0 ? <AddFab label={t('shares.empty.action')} onPress={create} style={fab.style} /> : null}
    </View>
  );
}
