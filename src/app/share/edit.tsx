import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Switch, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { CategoryBadge } from '@/components/CategoryBadge';
import { ChoiceSheet } from '@/components/ChoiceSheet';
import { FormField } from '@/components/FormField';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { ShareBadge } from '@/components/ShareBadge';
import { TextField } from '@/components/TextField';
import { Touchable } from '@/components/Touchable';
import { WalletSheet } from '@/components/WalletSheet';
import { brandLogo } from '@/brands/logos';
import { billsReady } from '@/db/billsRepository';
import { listCategories } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { unlessGone } from '@/db/errors';
import { deleteShare, getShare, putShare, saveShare, setShareEnded, type ShareMemberInput } from '@/db/sharesRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useWallets } from '@/hooks/useWallets';
import { useT } from '@/i18n';
import { formatDayMonthYear } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import type { Id, ShareMember, ShareWithMembers } from '@/types/models';
import { firstMonthlyDue } from '@/utils/bills';
import { categoryName } from '@/utils/categoryNames';
import { errorAlert } from '@/utils/errorMessage';
import { localDayKey } from '@/utils/format';
import { hapticSuccess, hapticTick } from '@/utils/haptics';
import { currencySymbol, formatMoney, formatQuickAmount } from '@/utils/money';
import {
  billDate,
  brandSuggestions,
  formatMonthSpan,
  lastBilledMonth,
  leavingMonth,
  matchBrand,
  memberDues,
  MEMBER_NAME_MAX,
  monthsBetween,
  nextAmountMonth,
  SHARE_NAME_MAX,
  SHARE_SLOTS_MAX,
  shiftMonth,
  suggestAmount,
  withAmount,
} from '@/utils/shares';

interface DraftMember {
  key: string;
  /** The saved member (absent for a new one). */
  saved?: ShareMember;
  name: string;
  /** Digits as typed. */
  amount: string;
  startMonth: string;
  endMonth: string | null;
}

interface Draft {
  name: string;
  /** The first letter even when the name matches a logo. */
  letter: boolean;
  price: string;
  slots: number;
  billingDay: number;
  walletId: Id | null;
  categoryId: Id | null;
  members: DraftMember[];
  /** Shown on the Bills calendar (0.14.0). */
  asBill: boolean;
}

const invalidate = () => useAppStore.getState().invalidateData();
/** Where a deleted share's editor goes back to (its own screen is gone). */
const SHARES_TAB = '/shares' as const;
const digitsOf = (v: string) => (/\d/.test(v) ? v.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15) : '');
const shown = (digits: string) => (digits === '' ? '' : formatQuickAmount(Number(digits), 'IDR'));
/** How many billed months back a member's first month can go (dues from before TangTu). */
const START_BACK = 24;

/**
 * A shared subscription's editor (0.11.0, §4). The service is picked by typing its name (owner's option 1): the
 * badge follows as you type — the first letter, then the service's logo once the name says it — and matching
 * services are offered to finish the name; "Use the first letter" keeps the letter. Price and slots suggest a
 * member's amount (price ÷ slots, rounded down); each member's amount is set by hand. A member with payments is
 * not deleted but leaves after their last month; a share with payments is ended, not deleted.
 */
export default function ShareEditorScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, tp, lang } = translator;
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? null;

  const load = useCallback(
    async (db: Db) => {
      const [share, categories, ready] = await Promise.all([id === null ? null : getShare(db, id), listCategories(db, 'INCOME'), billsReady(db)]);
      return { share, categories, billsReady: ready };
    },
    [id],
  );
  const { data, error, reload, db } = useDbQuery(load);
  const wallets = useWallets();
  const existing = data?.share ?? null;
  const now = useMemo(() => new Date(), []);
  const [edits, setEdits] = useState<Draft | null>(null);
  const [sheet, setSheet] = useState<'day' | 'wallet' | 'category' | null>(null);
  /** The member whose "Billing starts" month is being picked. */
  const [startFor, setStartFor] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newKeys, setNewKeys] = useState(0);

  const fromShare = (s: ShareWithMembers | null): Draft =>
    s
      ? {
          name: s.name,
          letter: s.logo === null && matchBrand(s.name) !== null,
          price: String(s.price),
          slots: s.slots,
          billingDay: s.billing_day,
          walletId: s.wallet_id,
          categoryId: s.category_id,
          members: s.members.map((m) => ({
            key: m.id,
            saved: m,
            name: m.name,
            amount: String(memberDues(s, m, now).rate),
            startMonth: m.start_month,
            endMonth: m.end_month,
          })),
          asBill: Boolean(s.bill),
        }
      : { name: '', letter: false, price: '', slots: 6, billingDay: now.getDate(), walletId: null, categoryId: null, members: [], asBill: false };
  const draft = edits ?? (id === null || data ? fromShare(existing) : null);
  const set = (patch: Partial<Draft>) => setEdits({ ...(draft as Draft), ...patch });
  const setMember = (key: string, patch: Partial<DraftMember>) =>
    set({ members: (draft as Draft).members.map((m) => (m.key === key ? { ...m, ...patch } : m)) });

  // A category made through "New income category" is chosen when we come back (as in the transaction form).
  useFocusEffect(
    useCallback(() => {
      const picked = useAppStore.getState().pickedCategoryId;
      if (picked !== null) {
        useAppStore.getState().setPickedCategoryId(null);
        setEdits((prev) => (prev ? { ...prev, categoryId: picked } : prev));
      }
    }, []),
  );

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
  if (id !== null && data && !existing) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <Card>
          <AppText tone="muted">{t('error.share.notFound')}</AppText>
        </Card>
      </View>
    );
  }
  if (!draft) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const categories = data?.categories ?? [];
  const matched = matchBrand(draft.name);
  const logo = draft.letter ? null : matched;
  const suggestions = brandSuggestions(draft.name);
  const price = Number(draft.price || 0);
  const perSlot = suggestAmount(price, draft.slots);
  const wallet = wallets.wallets.find((w) => w.id === draft.walletId) ?? null;
  const category = categories.find((x) => x.id === draft.categoryId) ?? null;
  const hasPayments = existing?.members.some((m) => m.paid_months > 0) ?? false;
  const money = (n: number) => formatMoney(n, 'IDR');
  const nextBillMonth = shiftMonth(lastBilledMonth(now, draft.billingDay), 1);
  const membersMonthly = draft.members
    .filter((m) => m.endMonth === null || m.endMonth >= lastBilledMonth(now, draft.billingDay))
    .reduce((sum, m) => sum + Number(m.amount || 0), 0);

  const billedMonth = lastBilledMonth(now, draft.billingDay);
  /** "Oct 2026 · 3 months unpaid", or "Jan 2027 · first bill 12 Jan 2027" when nothing is owed yet. */
  const startText = (key: string) =>
    key <= billedMonth
      ? t('shares.edit.member.start.owed', { month: formatMonthSpan([key], lang), months: tp('count.months', monthsBetween(key, billedMonth) + 1) })
      : t('shares.edit.member.start.first', { month: formatMonthSpan([key], lang), date: formatDayMonthYear(billDate(key, draft.billingDay), lang) });
  /** The months a first bill can be: the next one (nothing owed yet), then back through the last two years. */
  const startOptions = (m: DraftMember) => {
    const keys = [nextBillMonth, ...Array.from({ length: START_BACK }, (_, i) => shiftMonth(billedMonth, -i))];
    if (!keys.includes(m.startMonth)) keys.unshift(m.startMonth);
    // A member who already left can't start after their last month.
    return keys.filter((k) => m.endMonth === null || k <= m.endMonth).sort().reverse();
  };

  const addMember = () => {
    hapticTick();
    setNewKeys(newKeys + 1);
    set({
      members: [
        ...draft.members,
        { key: `new-${newKeys}`, name: '', amount: perSlot > 0 ? String(perSlot) : '', startMonth: nextBillMonth, endMonth: null },
      ],
    });
  };

  /** A member without payments goes; one with payments stays in history and leaves after their last month. */
  const removeMember = (m: DraftMember) => {
    hapticTick();
    if (m.saved && m.saved.paid_months > 0 && existing) {
      setMember(m.key, { endMonth: leavingMonth(memberDues(existing, m.saved, now)) ?? m.saved.start_month });
    } else {
      set({ members: draft.members.filter((x) => x.key !== m.key) });
    }
  };

  const memberInputs = (): ShareMemberInput[] =>
    draft.members.map((m) => {
      const amount = Number(m.amount || 0);
      if (!m.saved) return { name: m.name, startMonth: m.startMonth, endMonth: null, amounts: [{ from_month: m.startMonth, amount }] };
      const saved = m.saved;
      const unchanged = existing ? memberDues(existing, saved, now).rate === amount : false;
      return {
        id: saved.id,
        name: m.name,
        // Only a member without payments can move it (the sheet isn't offered otherwise).
        startMonth: saved.paid_months > 0 ? saved.start_month : m.startMonth,
        endMonth: m.endMonth,
        amounts:
          unchanged || !existing
            ? saved.amounts
            : withAmount(saved.amounts, nextAmountMonth(existing, { start_month: m.startMonth }, now), amount),
      };
    });

  /**
   * The share's bill (0.14.0): undefined leaves it alone (the database can't say, or nothing changed); null takes it
   * off the calendar; a new one is first due on the next billing day from today.
   */
  const billInput = () => {
    if (!data?.billsReady) return undefined;
    if (!draft.asBill) return existing?.bill ? null : undefined;
    const had = existing?.bill;
    if (had) return { firstDue: had.first_due, walletId: had.wallet_id, categoryId: had.category_id };
    return { firstDue: firstMonthlyDue(draft.billingDay, localDayKey(now)), walletId: draft.walletId, categoryId: null };
  };

  const save = async () => {
    if (busy) return;
    setTried(true);
    if (!draft.name.trim() || price <= 0 || draft.members.some((m) => !m.name.trim() || Number(m.amount || 0) <= 0)) return;
    setBusy(true);
    try {
      const input = {
        name: draft.name,
        logo,
        billingDay: draft.billingDay,
        price,
        slots: draft.slots,
        walletId: draft.walletId,
        categoryId: draft.categoryId,
        members: memberInputs(),
      };
      if (existing) {
        const before = existing;
        await saveShare(db, existing.id, input, existing.ended_at, billInput());
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.share.saved'),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await putShare(db, before);
            invalidate();
          },
        });
      } else {
        const newId = await saveShare(db, null, input, null, billInput());
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.share.added', { name: draft.name.trim() }),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await deleteShare(db, newId).catch(unlessGone('share.notFound'));
            invalidate();
          },
        });
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const end = async (s: ShareWithMembers) => {
    try {
      await setShareEnded(db, s.id, new Date().toISOString());
      invalidate();
      router.back();
      showToast({
        message: t('toast.share.ended', { name: s.name }),
        actionLabel: t('common.undo'),
        onAction: async () => {
          await setShareEnded(db, s.id, s.ended_at);
          invalidate();
        },
      });
    } catch (e) {
      fail(e);
    }
  };

  const remove = (s: ShareWithMembers) => {
    showAlert(t('dialog.deleteShare.title'), t('dialog.deleteShare.body', { name: s.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            const removed = await deleteShare(db, s.id);
            invalidate();
            // Back past the subscription's own screen, which no longer exists.
            router.dismissTo(SHARES_TAB);
            showToast({
              kind: 'deleted',
              message: t('toast.share.deleted', { name: s.name }),
              actionLabel: t('common.undo'),
              onAction: async () => {
                await putShare(db, removed);
                invalidate();
              },
            });
          } catch (e) {
            fail(e);
          }
        },
      },
    ]);
  };

  const fieldButton = (label: string, value: string, onPress: () => void, leading?: React.ReactNode) => (
    <Touchable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 48,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: c.border,
        backgroundColor: pressed ? c.track : c.surface,
      })}
    >
      {leading}
      <AppText variant="body" numberOfLines={1} style={{ flex: 1 }}>
        {value}
      </AppText>
      <Icon name="chevron-down" size={14} color={c.text} />
    </Touchable>
  );

  const stepButton = (icon: 'remove' | 'add' | 'chevron-back' | 'chevron-forward', label: string, onPress: () => void, disabled: boolean) => (
    <Touchable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? c.border : c.track,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} size={18} color={c.text} />
    </Touchable>
  );

  const nameMessage = tried && !draft.name.trim() ? t('error.share.nameEmpty') : null;
  const priceMessage = tried && price <= 0 ? t('error.share.price') : null;

  return (
    <>
      <Stack.Screen options={{ title: t(existing ? 'screen.editShare' : 'screen.newShare') }} />
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
      >
        <FormField label={t('shares.edit.service')} message={nameMessage}>
          <TextField
            value={draft.name}
            onChangeText={(name) => set({ name })}
            placeholder={t('shares.edit.service.placeholder')}
            accessibilityLabel={t('shares.edit.service')}
            maxLength={SHARE_NAME_MAX}
            autoCapitalize="words"
            returnKeyType="done"
            leading={<ShareBadge name={draft.name} logo={logo} size={30} />}
          />
          {suggestions.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {suggestions.map((s) => (
                <Touchable
                  key={s.key}
                  onPress={() => {
                    hapticTick();
                    set({ name: s.title, letter: false });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('shares.edit.useName', { name: s.title })}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingLeft: 4,
                    paddingRight: spacing.md,
                    paddingVertical: 4,
                    borderRadius: radius.pill,
                    backgroundColor: pressed ? c.border : c.track,
                  })}
                >
                  <ShareBadge name={s.title} logo={s.key} size={26} />
                  <AppText variant="label">{s.title}</AppText>
                </Touchable>
              ))}
            </View>
          ) : null}
          {matched ? (
            <Touchable
              onPress={() => set({ letter: !draft.letter })}
              accessibilityRole="button"
              hitSlop={6}
              style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}
            >
              <AppText variant="label" style={{ color: c.primaryText }}>
                {draft.letter ? t('shares.edit.useLogo', { name: brandLogo(matched)?.title ?? '' }) : t('shares.edit.useLetter')}
              </AppText>
            </Touchable>
          ) : null}
          {!draft.letter && matched ? (
            <AppText variant="caption" tone="muted">
              {t('shares.edit.logoNote')}
            </AppText>
          ) : null}
        </FormField>

        <FormField label={t('shares.edit.price')} message={priceMessage}>
          <TextField
            value={shown(draft.price)}
            onChangeText={(v) => set({ price: digitsOf(v) })}
            placeholder={t('shares.edit.price.placeholder')}
            accessibilityLabel={t('shares.edit.price')}
            keyboardType="number-pad"
            inputMode="numeric"
            leading={
              <AppText variant="label" tone="muted">
                {currencySymbol('IDR')}
              </AppText>
            }
          />
        </FormField>

        <FormField label={t('shares.edit.slots')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            {stepButton('remove', t('shares.edit.slots.fewer'), () => set({ slots: draft.slots - 1 }), draft.slots <= 1)}
            <AppText variant="heading" style={{ minWidth: 72, textAlign: 'center' }} accessibilityLiveRegion="polite">
              {tp('count.slots', draft.slots)}
            </AppText>
            {stepButton('add', t('shares.edit.slots.more'), () => set({ slots: draft.slots + 1 }), draft.slots >= SHARE_SLOTS_MAX)}
          </View>
          <AppText variant="caption" tone="muted">
            {perSlot > 0 ? t('shares.edit.perSlot', { amount: money(perSlot) }) : t('shares.edit.slots.hint')}
          </AppText>
        </FormField>

        <FormField label={t('shares.edit.day')}>
          {fieldButton(t('shares.edit.day'), t('shares.edit.day.value', { day: String(draft.billingDay) }), () => setSheet('day'), (
            <Icon name="calendar-outline" size={18} color={c.text} />
          ))}
          <AppText variant="caption" tone="muted">
            {t('shares.edit.day.hint')}
          </AppText>
        </FormField>

        <FormField label={t('tx.wallet.into')}>
          {fieldButton(
            t('tx.wallet.into'),
            wallet ? wallets.name(wallet) : wallets.main ? wallets.name(wallets.main) : t('wallet.main'),
            () => setSheet('wallet'),
            wallet ? <CategoryBadge icon={wallet.icon} tint={wallet.tint} size={28} /> : wallets.main ? <CategoryBadge icon={wallets.main.icon} tint={wallets.main.tint} size={28} /> : null,
          )}
        </FormField>

        <FormField label={t('tx.category')} optional>
          {categories.length > 0
            ? fieldButton(
                t('tx.category'),
                category ? categoryName(category, lang) : t('shares.pay.pickCategory'),
                () => setSheet('category'),
                category ? <CategoryBadge icon={category.icon} tint={category.tint} size={28} /> : null,
              )
            : null}
          <Button
            label={t('shares.pay.newCategory')}
            kind="ghost"
            size="sm"
            icon="add"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => router.push({ pathname: '/category/edit', params: { kind: 'INCOME', pick: '1' } })}
          />
        </FormField>

        {data?.billsReady ? (
          <Card style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Icon name="calendar-outline" size={20} color={c.text} />
              <AppText variant="label" style={{ flex: 1 }}>
                {t('shares.edit.asBill')}
              </AppText>
              <Switch
                value={draft.asBill}
                onValueChange={(asBill) => set({ asBill })}
                accessibilityLabel={t('shares.edit.asBill')}
                trackColor={{ false: c.track, true: c.primary }}
                thumbColor={c.surface}
              />
            </View>
            <AppText variant="caption" tone="muted">
              {t('shares.edit.asBill.hint')}
            </AppText>
          </Card>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" tone="muted">
            {t('shares.members')}
          </AppText>
          {draft.members.map((m) => {
            const leaving = m.saved && m.endMonth !== null && m.endMonth !== m.saved.end_month;
            const gone = m.endMonth !== null && !leaving && m.endMonth < lastBilledMonth(now, draft.billingDay);
            const amount = Number(m.amount || 0);
            const changed = m.saved && existing ? memberDues(existing, m.saved, now).rate !== amount && amount > 0 : false;
            // A member with payments keeps their first month: the payments are counted from it.
            const editableStart = !m.saved || m.saved.paid_months === 0;
            const message =
              tried && !m.name.trim() ? t('error.share.memberName') : tried && amount <= 0 ? t('error.share.amount') : null;
            return (
              <Card key={m.key} style={{ gap: spacing.sm, opacity: gone ? 0.6 : 1 }}>
                {message ? (
                  <AppText variant="label" style={{ color: c.primaryText }} accessibilityLiveRegion="polite">
                    {message}
                  </AppText>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <TextField
                    value={m.name}
                    onChangeText={(name) => setMember(m.key, { name })}
                    placeholder={t('shares.edit.member.placeholder')}
                    accessibilityLabel={t('shares.edit.member.name')}
                    maxLength={MEMBER_NAME_MAX}
                    autoCapitalize="words"
                    style={{ flex: 1 }}
                  />
                  <TextField
                    value={shown(m.amount)}
                    onChangeText={(v) => setMember(m.key, { amount: digitsOf(v) })}
                    placeholder={perSlot > 0 ? formatQuickAmount(perSlot, 'IDR') : '0'}
                    accessibilityLabel={t('shares.edit.member.amount', { name: m.name || t('shares.edit.member.placeholder') })}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    style={{ width: 124 }}
                    leading={
                      <AppText variant="caption" tone="muted">
                        {currencySymbol('IDR')}
                      </AppText>
                    }
                  />
                  {gone ? null : (
                    <Touchable
                      onPress={() => (leaving ? setMember(m.key, { endMonth: m.saved?.end_month ?? null }) : removeMember(m))}
                      accessibilityRole="button"
                      accessibilityLabel={leaving ? t('shares.edit.member.keep', { name: m.name }) : t('shares.edit.member.remove', { name: m.name })}
                      hitSlop={6}
                      style={({ pressed }) => ({ padding: spacing.xs, opacity: pressed ? 0.6 : 1 })}
                    >
                      <Icon name={leaving ? 'arrow-undo-outline' : 'close'} size={20} color={c.textMuted} />
                    </Touchable>
                  )}
                </View>
                {editableStart ? (
                  <Touchable
                    onPress={() => setStartFor(m.key)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('shares.edit.member.start')}: ${startText(m.startMonth)}`}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                      minHeight: 48,
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.md,
                      backgroundColor: pressed ? c.border : c.track,
                    })}
                  >
                    <Icon name="calendar-outline" size={18} color={c.text} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="caption" tone="muted">
                        {t('shares.edit.member.start')}
                      </AppText>
                      <AppText variant="body" numberOfLines={2}>
                        {startText(m.startMonth)}
                      </AppText>
                    </View>
                    <Icon name="chevron-down" size={14} color={c.text} />
                  </Touchable>
                ) : null}
                {m.saved && (leaving || gone || changed || !editableStart) ? (
                  <AppText variant="caption" tone="muted">
                    {leaving && m.endMonth
                      ? t('shares.edit.member.leaving', { month: formatMonthSpan([m.endMonth], lang) })
                      : gone && m.endMonth
                        ? t('shares.member.left', { month: formatMonthSpan([m.endMonth], lang) })
                        : changed && existing
                          ? t('shares.edit.member.changed', {
                              date: formatDayMonthYear(billDate(nextAmountMonth(existing, { start_month: m.startMonth }, now), draft.billingDay), lang),
                              amount: money(memberDues(existing, m.saved, now).rate),
                            })
                          : t('shares.edit.member.locked', { month: formatMonthSpan([m.saved.start_month], lang) })}
                  </AppText>
                ) : null}
              </Card>
            );
          })}
          <Button label={t('shares.edit.addMember')} kind="soft" icon="person-add-outline" onPress={addMember} />
          {draft.members.length > 0 && price > 0 ? (
            <AppText variant="caption" tone="muted">
              {membersMonthly <= price
                ? t('shares.edit.summary', { members: money(membersMonthly), mine: money(price - membersMonthly) })
                : t('shares.stat.over', { amount: money(membersMonthly - price) })}
            </AppText>
          ) : null}
        </View>

        <View style={{ gap: spacing.sm }}>
          <Button label={t('common.save')} onPress={() => void save()} loading={busy} />
          {existing && existing.ended_at === null ? (
            hasPayments ? (
              <>
                <Button label={t('shares.end')} kind="soft" icon="stop-circle-outline" onPress={() => void end(existing)} />
                <AppText variant="caption" tone="muted">
                  {t('shares.end.hint')}
                </AppText>
              </>
            ) : (
              <>
                <Button label={t('shares.delete')} kind="danger" icon="trash-outline" onPress={() => remove(existing)} />
                <AppText variant="caption" tone="muted">
                  {t('shares.delete.hint')}
                </AppText>
              </>
            )
          ) : null}
        </View>
      </KeyboardAwareScrollView>

      {startFor !== null &&
        (() => {
          const member = draft.members.find((x) => x.key === startFor);
          if (!member) return null;
          return (
            <ChoiceSheet
              title={t('shares.edit.member.start')}
              hint={t('shares.edit.member.start.hint')}
              maxHeight={380}
              options={startOptions(member).map((key) => ({
                key,
                label: formatMonthSpan([key], lang),
                detail:
                  key <= billedMonth
                    ? t('shares.edit.member.start.unpaid', { months: tp('count.months', monthsBetween(key, billedMonth) + 1) })
                    : t('shares.member.firstBill', { date: formatDayMonthYear(billDate(key, draft.billingDay), lang) }),
              }))}
              value={member.startMonth}
              onClose={() => setStartFor(null)}
              onPick={(key) => {
                setMember(member.key, { startMonth: key });
                setStartFor(null);
              }}
            />
          );
        })()}
      {sheet === 'day' && (
        <BottomSheet visible onClose={() => setSheet(null)}>
          <View style={{ gap: spacing.md }}>
            <View>
              <AppText variant="title" accessibilityRole="header">{t('shares.edit.day')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('shares.edit.day.hint')}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }} accessibilityRole="radiogroup">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                const on = day === draft.billingDay;
                return (
                  <Touchable
                    key={day}
                    onPress={() => {
                      hapticTick();
                      set({ billingDay: day });
                      setSheet(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={t('shares.edit.day.value', { day: String(day) })}
                    style={({ pressed }) => ({
                      width: '13%',
                      aspectRatio: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: radius.sm,
                      backgroundColor: on ? c.primary : pressed ? c.border : c.track,
                    })}
                  >
                    <AppText variant="label" tone={on ? 'onPrimary' : 'default'}>
                      {String(day)}
                    </AppText>
                  </Touchable>
                );
              })}
            </View>
          </View>
        </BottomSheet>
      )}
      {sheet === 'wallet' && (
        <WalletSheet
          title={t('tx.wallet.into')}
          wallets={wallets.wallets}
          balances={wallets.balances}
          selected={wallet?.id ?? wallets.main?.id ?? null}
          reveals={() => true}
          onClose={() => setSheet(null)}
          onPick={(choice) => {
            if (choice !== 'all') set({ walletId: choice });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'category' && (
        <ChoiceSheet
          title={t('tx.category')}
          options={categories.map((x) => ({
            key: x.id,
            label: categoryName(x, lang),
            leading: <CategoryBadge icon={x.icon} tint={x.tint} size={32} />,
          }))}
          value={draft.categoryId ?? ''}
          onClose={() => setSheet(null)}
          onPick={(key) => {
            set({ categoryId: key });
            setSheet(null);
          }}
        />
      )}
    </>
  );
}
