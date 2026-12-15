import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { ShareBadge } from '@/components/ShareBadge';
import { Touchable } from '@/components/Touchable';
import { listCategories } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import { getShare, recordSharePayment, setShareEnded } from '@/db/sharesRepository';
import { deleteTransaction } from '@/db/transactionsRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useWallets } from '@/hooks/useWallets';
import { useT } from '@/i18n';
import { formatDayMonth, formatDayMonthYear } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import type { Category, Id, ShareMember, ShareWithMembers } from '@/types/models';
import { categoryName } from '@/utils/categoryNames';
import { errorAlert } from '@/utils/errorMessage';
import { hapticSuccess, hapticTick } from '@/utils/haptics';
import { formatMoney } from '@/utils/money';
import { billDate, formatMonthSpan, memberDues, paymentNote, settle, shareTotals } from '@/utils/shares';

const invalidate = () => useAppStore.getState().invalidateData();

/**
 * One shared subscription (0.11.0, §4): what it costs, what's still to collect, and each member with what they
 * owe and since when — calm words, never red. "Paid" on a member opens the payment sheet. Edit is top right.
 */
export default function ShareScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, tp, lang } = translator;
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(async (db: Db) => ({ share: await getShare(db, id), categories: await listCategories(db, 'INCOME') }), [id]);
  const { data, error, reload, db } = useDbQuery(load);
  const share = data?.share ?? null;
  const now = useMemo(() => (data ? new Date() : new Date()), [data]);
  const [paying, setPaying] = useState<ShareMember | null>(null);

  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  if (error && !data) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <LoadError onRetry={() => void reload()} />
      </View>
    );
  }
  if (data && !share) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <Stack.Screen options={{ title: t('tabs.shares') }} />
        <Card>
          <AppText tone="muted">{t('error.share.notFound')}</AppText>
        </Card>
      </View>
    );
  }
  if (!share) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const totals = shareTotals(share, now);
  const isEnded = share.ended_at !== null;
  const money = (n: number) => formatMoney(n, 'IDR');

  const restart = async () => {
    try {
      await setShareEnded(db, share.id, null);
      invalidate();
      showToast({
        message: t('toast.share.restarted', { name: share.name }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await setShareEnded(db, share.id, share.ended_at);
          invalidate();
        },
      });
    } catch (e) {
      fail(e);
    }
  };

  const status = (m: ShareMember) => {
    const d = memberDues(share, m, now);
    if (d.owed.length > 0 && d.unpaidSince) {
      return t('shares.member.owes', {
        date: formatDayMonth(d.unpaidSince, lang),
        months: tp('count.months', d.owed.length),
        amount: money(d.owedAmount),
      });
    }
    if (d.paidThrough) return t('shares.member.paidUpTo', { date: formatDayMonth(billDate(d.paidThrough, share.billing_day), lang) });
    if (d.nextBill) return t('shares.member.firstBill', { date: formatDayMonthYear(d.nextBill, lang) });
    return t('shares.member.nothing');
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: share.name,
        }}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
      >
        {error ? <LoadError onRetry={() => void reload()} /> : null}

        <Card style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <ShareBadge name={share.name} logo={share.logo} size={52} dimmed={isEnded} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="title" accessibilityRole="header" numberOfLines={2}>
                {share.name}
              </AppText>
              <AppText variant="caption" tone="muted">
                {t('shares.detail.meta', { price: money(share.price), day: String(share.billing_day), slots: tp('count.slots', share.slots) })}
              </AppText>
            </View>
            {/* Edit lives in the screen, not the header (0.12.0): on iOS 26+ the header puts its items in a glass
                capsule, which the owner didn't like. A labelled pill, the height of the members' Paid buttons. */}
            <Button
              label={t('common.edit')}
              kind="soft"
              size="sm"
              icon="create-outline"
              accessibilityLabel={t('shares.editShare')}
              hitSlop={6}
              onPress={() => router.push({ pathname: '/share/edit', params: { id: share.id } })}
            />
          </View>
          {isEnded && share.ended_at ? (
            <View style={{ gap: spacing.sm }}>
              <AppText variant="caption" tone="muted">
                {t('shares.detail.endedOn', { date: formatDayMonthYear(new Date(share.ended_at), lang) })}
              </AppText>
              <Button label={t('shares.restart')} kind="soft" size="sm" icon="refresh" onPress={() => void restart()} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Stat label={t('shares.stat.toCollect')} value={money(totals.owed)} />
            {isEnded ? null : <Stat label={t('shares.stat.members')} value={money(totals.members)} />}
            {isEnded ? null : <Stat label={t('shares.stat.mine')} value={totals.mine >= 0 ? money(totals.mine) : money(0)} />}
          </View>
          {!isEnded && totals.mine < 0 ? (
            <AppText variant="caption" tone="muted">
              {t('shares.stat.over', { amount: money(-totals.mine) })}
            </AppText>
          ) : null}
          {/* The bill for the whole group as a picture (0.12.0): our own button, not a header item (on iOS 26+ the
              header groups its items in a glass capsule, which the owner didn't like). */}
          {share.members.length > 0 ? (
            <Button
              label={t('shareCard.sendGroup')}
              kind="soft"
              icon="share-outline"
              onPress={() => router.push({ pathname: '/share/card', params: { id: share.id } })}
            />
          ) : null}
        </Card>

        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" tone="muted">
            {t('shares.members')}
          </AppText>
          {share.members.length === 0 ? (
            <Card>
              <AppText tone="muted">{t('shares.members.none')}</AppText>
            </Card>
          ) : (
            <Card style={{ gap: spacing.md }}>
              {share.members.map((m, i) => {
                const d = memberDues(share, m, now);
                return (
                  <View key={m.id} style={{ gap: spacing.md }}>
                    {i > 0 ? <View style={{ height: 1, backgroundColor: c.border }} /> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <AppText variant="heading" numberOfLines={1}>
                          {m.name}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                          {status(m)}
                        </AppText>
                        <AppText variant="caption" tone="muted">
                          {d.left && m.end_month
                            ? t('shares.member.left', { month: formatMonthSpan([m.end_month], lang) })
                            : t('shares.member.rate', { amount: money(d.rate) })}
                        </AppText>
                      </View>
                      {/* Their own bill as a picture (0.12.0). */}
                      <Touchable
                        onPress={() => router.push({ pathname: '/share/card', params: { id: share.id, member: m.id } })}
                        accessibilityRole="button"
                        accessibilityLabel={t('shareCard.sendMember', { name: m.name })}
                        hitSlop={6}
                        style={({ pressed }) => ({
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: pressed ? c.border : c.track,
                        })}
                      >
                        <Icon name="share-outline" size={18} color={c.text} />
                      </Touchable>
                      {d.owed.length > 0 ? (
                        <Button
                          label={t('shares.paid')}
                          size="sm"
                          icon="checkmark"
                          accessibilityLabel={t('shares.paid.label', { name: m.name })}
                          onPress={() => setPaying(m)}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </Card>
          )}
          <Button
            label={t('shares.editMembers')}
            kind="soft"
            icon="person-add-outline"
            onPress={() => router.push({ pathname: '/share/edit', params: { id: share.id } })}
          />
        </View>
      </ScrollView>

      {paying && (
        <PaySheet
          share={share}
          member={paying}
          categories={data?.categories ?? []}
          now={now}
          onClose={() => setPaying(null)}
          onFail={fail}
          db={db}
        />
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2, padding: spacing.sm, borderRadius: radius.md, backgroundColor: theme.colors.track }}>
      <AppText variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </AppText>
      <AppText variant="label" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
    </View>
  );
}

/**
 * The payment (§4): how many of the owed months (all by default, fewer oldest first), where it goes (the share's
 * wallet and income category, changeable right here, no second sheet), today's date and the note it will carry.
 * Saving writes one income transaction and offers Undo.
 */
function PaySheet({
  share,
  member,
  categories,
  now,
  onClose,
  onFail,
  db,
}: {
  share: ShareWithMembers;
  member: ShareMember;
  categories: readonly Category[];
  now: Date;
  onClose: () => void;
  onFail: (e: unknown) => void;
  db: Db;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, tp, lang } = translator;
  const wallets = useWallets();
  const dues = memberDues(share, member, now);
  const [months, setMonths] = useState(dues.owed.length);
  const [open, setOpen] = useState<'wallet' | 'category' | null>(null);
  const [walletId, setWalletId] = useState<Id | null>(share.wallet_id);
  const [categoryId, setCategoryId] = useState<Id | null>(
    categories.some((x) => x.id === share.category_id) ? share.category_id : categories.length === 1 ? categories[0].id : null,
  );
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);

  const wallet = wallets.wallets.find((w) => w.id === walletId) ?? wallets.main;
  const category = categories.find((x) => x.id === categoryId) ?? null;
  const paid = settle(dues, member.amounts, months);
  const note = paymentNote(share.name, member.name, paid.months, lang);
  const money = (n: number) => formatMoney(n, 'IDR');

  const save = async () => {
    if (busy) return;
    if (!category) {
      setMissing(true);
      setOpen('category');
      return;
    }
    setBusy(true);
    try {
      const txId = await recordSharePayment(db, {
        shareId: share.id,
        memberId: member.id,
        months: paid.months.length,
        amount: paid.amount,
        ...(wallet ? { walletId: wallet.id } : null),
        categoryId: category.id,
        note,
        occurredAt: new Date().toISOString(),
      });
      invalidate();
      hapticSuccess();
      onClose();
      showToast({
        message: t('toast.share.paid', { name: member.name, amount: money(paid.amount) }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await deleteTransaction(db, txId).catch(unlessGone('transaction.notFound'));
          invalidate();
        },
      });
    } catch (e) {
      onFail(e);
    } finally {
      setBusy(false);
    }
  };

  const step = (delta: number) => {
    const next = Math.max(1, Math.min(dues.owed.length, months + delta));
    if (next !== months) {
      hapticTick();
      setMonths(next);
    }
  };

  const picker = (label: string, value: string, badge: React.ReactNode, which: 'wallet' | 'category') => (
    <Touchable
      onPress={() => setOpen(open === which ? null : which)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open === which }}
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 52,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: c.border,
        backgroundColor: pressed ? c.track : c.surface,
      })}
    >
      {badge}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption" tone="muted">
          {label}
        </AppText>
        <AppText variant="body" numberOfLines={1}>
          {value}
        </AppText>
      </View>
      <Icon name={open === which ? 'chevron-up' : 'chevron-down'} size={16} color={c.text} />
    </Touchable>
  );

  const option = (key: string, label: string, badge: React.ReactNode, on: boolean, pick: () => void) => (
    <Touchable
      key={key}
      onPress={() => {
        hapticTick();
        pick();
        setOpen(null);
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 48,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: on || pressed ? c.track : 'transparent',
      })}
    >
      {badge}
      <AppText variant="body" numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </AppText>
      {on ? <Icon name="checkmark" size={18} color={c.primaryText} /> : null}
    </Touchable>
  );

  return (
    <BottomSheet visible onClose={onClose}>
      <ScrollView style={{ maxHeight: 620 }} contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <View>
          <AppText variant="title" accessibilityRole="header">{t('shares.pay.title', { name: member.name })}</AppText>
          <AppText variant="caption" tone="muted">
            {share.name}
          </AppText>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Touchable
            onPress={() => step(-1)}
            disabled={months <= 1}
            accessibilityRole="button"
            accessibilityLabel={t('shares.pay.fewer')}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? c.border : c.track,
              opacity: months <= 1 ? 0.4 : 1,
            })}
          >
            <Icon name="remove" size={20} color={c.text} />
          </Touchable>
          <View style={{ flex: 1, alignItems: 'center' }} accessibilityLiveRegion="polite">
            <AppText variant="heading">{tp('count.months', months)}</AppText>
            <AppText variant="caption" tone="muted">
              {formatMonthSpan(paid.months, lang)}
            </AppText>
          </View>
          <Touchable
            onPress={() => step(1)}
            disabled={months >= dues.owed.length}
            accessibilityRole="button"
            accessibilityLabel={t('shares.pay.more')}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? c.border : c.track,
              opacity: months >= dues.owed.length ? 0.4 : 1,
            })}
          >
            <Icon name="add" size={20} color={c.text} />
          </Touchable>
        </View>
        <AppText variant="caption" tone="muted" style={{ textAlign: 'center' }}>
          {months < dues.owed.length
            ? t('shares.pay.left', { months: tp('count.months', dues.owed.length - months) })
            : t('shares.pay.all')}
        </AppText>

        <AppText variant="display" style={{ textAlign: 'center' }}>
          {money(paid.amount)}
        </AppText>

        {picker(
          t('tx.wallet.into'),
          wallet ? wallets.name(wallet) : t('wallet.main'),
          wallet ? <CategoryBadge icon={wallet.icon} tint={wallet.tint} size={32} /> : null,
          'wallet',
        )}
        {open === 'wallet' ? (
          <View style={{ gap: 2 }} accessibilityRole="radiogroup">
            {wallets.wallets.map((w) =>
              option(w.id, wallets.name(w), <CategoryBadge icon={w.icon} tint={w.tint} size={30} />, w.id === wallet?.id, () => setWalletId(w.id)),
            )}
          </View>
        ) : null}

        {picker(
          t('tx.category'),
          category ? categoryName(category, lang) : t('shares.pay.pickCategory'),
          category ? <CategoryBadge icon={category.icon} tint={category.tint} size={32} /> : null,
          'category',
        )}
        {missing && !category ? (
          <AppText variant="label" style={{ color: c.primaryText }}>
            {t('error.transaction.category')}
          </AppText>
        ) : null}
        {open === 'category' ? (
          <View style={{ gap: 2 }} accessibilityRole="radiogroup">
            {categories.map((x) =>
              option(x.id, categoryName(x, lang), <CategoryBadge icon={x.icon} tint={x.tint} size={30} />, x.id === category?.id, () =>
                setCategoryId(x.id),
              ),
            )}
            <Button
              label={t('shares.pay.newCategory')}
              kind="ghost"
              size="sm"
              icon="add"
              onPress={() => {
                onClose();
                router.push({ pathname: '/category/edit', params: { kind: 'INCOME' } });
              }}
            />
          </View>
        ) : null}

        <View style={{ gap: 2 }}>
          <AppText variant="caption" tone="muted">
            {t('shares.pay.today', { date: formatDayMonthYear(now, lang) })}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {t('shares.pay.note', { note })}
          </AppText>
        </View>

        <Button label={t('shares.pay.save', { amount: money(paid.amount) })} onPress={() => void save()} loading={busy} />
        <Button label={t('common.cancel')} kind="soft" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}
