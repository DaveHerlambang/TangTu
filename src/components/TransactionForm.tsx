import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Dimensions, Switch, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardController, KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { CategoryBadge } from '@/components/CategoryBadge';
import { sameDay, startOfDay } from '@/components/CalendarGrid';
import { ChoiceSheet } from '@/components/ChoiceSheet';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { FormField } from '@/components/FormField';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { NumberPad } from '@/components/NumberPad';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TextField } from '@/components/TextField';
import { Touchable } from '@/components/Touchable';
import { listCategoriesByUse } from '@/db/categoriesRepository';
import {
  NOTE_MAX_LENGTH,
  createTransaction,
  deleteTransaction,
  getTransaction,
  putTransaction,
  updateTransaction,
} from '@/db/transactionsRepository';
import type { Db } from '@/db/db';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { formatDayMonth, formatWeekdayDayMonth, MONTHS_SHORT } from '@/i18n/dates';
import { useAppStore } from '@/store/useAppStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, spacing } from '@/theme/themes';
import { CATEGORY_KINDS, type Category, type CategoryKind, type Id, type Transaction, Move, Wallet } from '@/types/models';
import { walletAmountText } from '@/utils/cardText';
import { categoryName } from '@/utils/categoryNames';
import { owedFromBalance, statementFor } from '@/utils/creditCard';
import { localDayKey } from '@/utils/format';
import { dayDate } from '@/utils/bills';
import { errorAlert } from '@/utils/errorMessage';
import { fitFontSize } from '@/utils/fitText';
import { hapticNudge, hapticSuccess, hapticTick } from '@/utils/haptics';
import {
  DEFAULT_CURRENCY,
  EMPTY_ENTRY,
  entryToMinor,
  compactAmount,
  entrySize,
  formatCompactNumber,
  formatEntry,
  formatMoney,
  minorToEntry,
  pressKey,
  splitEntry,
  type AmountEntry,
  type Currency,
} from '@/utils/money';
import { showAlert } from '@/store/useDialogStore';
import { DomainError, unlessGone } from '@/db/errors';
import { Card } from '@/components/Card';
import { LoadError } from '@/components/LoadError';
import { AmountText } from '@/components/AmountText';
import { WalletSheet } from '@/components/WalletSheet';
import { createMove, deleteMove, getMove, putMove, updateMove } from '@/db/walletsRepository';
import { useWallets } from '@/hooks/useWallets';
import { useKeyboardFitted } from '@/platform/keyboardViewport';

interface Form {
  kind: CategoryKind;
  entry: AmountEntry;
  /** Always rupiah for new entries (§14.1); a transaction from 0.1.x keeps the currency it was logged in. */
  currency: Currency;
  categoryId: Id | null;
  /** 00:00 local of the chosen day. */
  day: Date;
  note: string;
  /** Move money between wallets (0.7.0) instead of logging spending or income: no category, two wallets. */
  move: boolean;
  /** The wallet paid from / come into (the move's "from"); null = the default (the shown wallet, else main). */
  walletId: Id | null;
  /** A move's "to"; null = the first other wallet. */
  toWalletId: Id | null;
  /** Money back (0.15.0): an expense that counts as minus. */
  refund: boolean;
}

type DateChoice = 'today' | 'yesterday' | 'pick';

const DAY_MS = 86_400_000;
const AMOUNT_SIZE = 44;
const PAD_MS = 240;
/** The calendar leaf beside the note: as tall as the note field. */
const LEAF_SIZE = 46;
/** A short side-to-side shake: "this one". */
const shake = () =>
  withSequence(withTiming(-8, { duration: 50 }), withRepeat(withTiming(8, { duration: 80 }), 3, true), withTiming(0, { duration: 50 }));
const invalidate = () => useAppStore.getState().invalidateData();

/** The chosen day at the clock time of `timeOf` (now for a new entry; the original time when editing). */
const occurredAt = (day: Date, timeOf: Date) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), timeOf.getHours(), timeOf.getMinutes(), timeOf.getSeconds()).toISOString();

/** Strips the joined category: what `putTransaction` writes back on Undo. */
const rowOf = ({ category: _category, ...row }: Transaction & { category?: Category }): Transaction => row;

/** The blinking caret after the amount while the pad is open (steady when the phone asks for less motion). */
function Caret({ color }: { color: string }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    opacity.set(withRepeat(withTiming(0, { duration: 530 }), -1, true));
    return () => cancelAnimation(opacity);
  }, [reduceMotion, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      style={[
        {
          width: 3,
          height: AMOUNT_SIZE - 6,
          borderRadius: 2,
          marginLeft: 4,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/**
 * Add / edit a transaction (§4), top to bottom in the order you think it: Expense | Income → the amount,
 * big and centred → category → day and note → Save; the day (a calendar leaf) and the note sit docked over the pad
 * since 0.10.0, so a note never waits behind it. The number pad stays away until the amount is tapped
 * (owner, 0.2.0: see the whole screen first, open the pad yourself); it slides in above Save and steps
 * aside when a category is picked, the day or the note is touched, ⌄ is pressed or Back. Save is always
 * enabled and always says "Save": pressed with something missing, it takes you there — the pad opens and the
 * amount shakes, or the grid scrolls into view — with a short line saying what to do (owner, 0.2.0: no
 * disabled button that changes its words). Saving closes, buzzes, and offers Undo.
 */
export function TransactionForm({
  editId,
  editMoveId = null,
  initialKind,
}: {
  editId: Id | null;
  /** Edit a move between wallets instead (0.7.0, route `move/[id]`). */
  editMoveId?: Id | null;
  initialKind?: CategoryKind | 'MOVE';
}) {
  const insets = useSafeAreaInsets();
  // Web (0.10.2): while the page sits above the keyboard, the home indicator is under the keyboard, so the bottom bar
  // drops its safe-area padding (on the phone KeyboardStickyView's offset does the same).
  const keyboardFitted = useKeyboardFitted();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t, lang } = translator;

  const loadExisting = useCallback((db: Db) => (editId === null ? Promise.resolve(null) : getTransaction(db, editId)), [editId]);
  const existingQuery = useDbQuery(loadExisting);
  // After Delete the row is gone, and the re-read would empty the screen while it slides away: keep the
  // last copy for those frames (0.4.2, B7).
  const [deleted, setDeleted] = useState<Awaited<ReturnType<typeof getTransaction>>>(null);
  const existing = existingQuery.data ?? deleted;
  const db = existingQuery.db;
  const loadMove = useCallback((d: Db) => (editMoveId === null ? Promise.resolve(null) : getMove(d, editMoveId)), [editMoveId]);
  const moveQuery = useDbQuery(loadMove);
  const [deletedMove, setDeletedMove] = useState<Move | null>(null);
  const existingMove = moveQuery.data ?? deletedMove;
  const wallets = useWallets();
  const countMoves = useAppStore((s) => s.countMoves);

  // The form = what was loaded (blank for a new one) + the user's edits (`form`, null until the first edit).
  const [form, setForm] = useState<Form | null>(() =>
    editId === null && editMoveId === null
      ? {
          kind: initialKind === 'INCOME' ? 'INCOME' : 'EXPENSE',
          entry: EMPTY_ENTRY,
          currency: DEFAULT_CURRENCY,
          categoryId: null,
          day: startOfDay(new Date()),
          note: '',
          move: initialKind === 'MOVE',
          walletId: null,
          toWalletId: null,
          refund: false,
        }
      : null,
  );
  const loaded = useMemo<Form | null>(
    () =>
      existing
        ? {
            kind: existing.kind,
            entry: minorToEntry(existing.amount, existing.currency),
            currency: existing.currency,
            categoryId: existing.category_id,
            day: startOfDay(new Date(existing.occurred_at)),
            note: existing.note,
            move: false,
            walletId: existing.wallet_id,
            toWalletId: null,
            refund: existing.refund === true,
          }
        : existingMove
          ? {
              kind: 'EXPENSE',
              entry: minorToEntry(existingMove.amount, DEFAULT_CURRENCY),
              currency: DEFAULT_CURRENCY,
              categoryId: null,
              day: startOfDay(new Date(existingMove.occurred_at)),
              note: existingMove.note,
              move: true,
              walletId: existingMove.from_wallet_id,
              toWalletId: existingMove.to_wallet_id,
              refund: false,
            }
          : null,
    [existing, existingMove],
  );
  const f = form ?? loaded;
  /**
   * Edits build on the latest form, not the one this render saw: two quick taps that land before a re-render
   * would otherwise both start from the same entry and one digit would be lost (0.4.2, B4).
   */
  const update = (patch: Partial<Form> | ((prev: Form) => Partial<Form>)) =>
    setForm((prev) => {
      const base = prev ?? loaded;
      if (!base) return prev;
      return { ...base, ...(typeof patch === 'function' ? patch(base) : patch) };
    });

  // A category just made through "+ New" is selected when we come back (see the category editor).
  const [pickedId, setPickedId] = useState<Id | null>(null);
  useFocusEffect(
    useCallback(() => {
      const id = useAppStore.getState().pickedCategoryId;
      if (id !== null) {
        useAppStore.getState().setPickedCategoryId(null);
        setPickedId(id);
      }
    }, []),
  );
  const categoryId = pickedId ?? f?.categoryId ?? null;

  const kind = f?.kind ?? (initialKind === 'INCOME' ? 'INCOME' : 'EXPENSE');
  const loadCategories = useCallback((d: Db) => listCategoriesByUse(d, kind), [kind]);
  const { data: active } = useDbQuery(loadCategories);
  const categories = useMemo(() => {
    // Right after Expense | Income is switched, the last read (of the other kind) is still here until the new
    // one lands: show only this kind's categories, never the old grid for a moment (0.4.2, B8).
    const list = (active ?? []).filter((cat) => cat.kind === kind);
    // Editing a transaction whose category was archived: keep it on the grid so it stays selected.
    if (existing && existing.kind === kind && !list.some((cat) => cat.id === existing.category_id)) return [existing.category, ...list];
    return list;
  }, [active, existing, kind]);

  const [padOpen, setPadOpen] = useState(false);
  // Until the amount button reports its width, assume the window less the screen's side padding (no jump on open).
  const [amountBoxWidth, setAmountBoxWidth] = useState(() => Dimensions.get('window').width - 2 * spacing.lg);
  const [sheet, setSheet] = useState<'date' | 'calendar' | null>(null);
  const [walletSheet, setWalletSheet] = useState<'from' | 'to' | null>(null);
  const [busy, setBusy] = useState(false);
  /** What Save last found missing; its line shows until that part is filled. */
  const [missing, setMissing] = useState<'amount' | 'category' | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof KeyboardAwareScrollView>>(null);
  const categoryY = useRef(0);
  const amountShake = useSharedValue(0);
  const categoryShake = useSharedValue(0);
  const amountShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: amountShake.get() }],
  }));
  const categoryShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: categoryShake.get() }],
  }));

  // The pad opens by growing its holder from 0 to the pad's height: the bar rises from the bottom while Save
  // stays put (no layout animation on Save — that made it drop in from above the pad).
  const reduceMotion = useReducedMotion();
  const padProgress = useSharedValue(0);
  const padHeight = useSharedValue(0);
  useEffect(() => {
    // The pad and the keyboard never share the screen: with both up, the amount was pushed out of sight while
    // you typed it (0.4.2, B1). Covers every way the pad opens, Save's nudge included.
    if (padOpen) void KeyboardController.dismiss();
    padProgress.set(
      withTiming(padOpen ? 1 : 0, {
        duration: reduceMotion ? 0 : PAD_MS,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [padOpen, reduceMotion, padProgress]);
  const padStyle = useAnimatedStyle(() => ({
    height: padHeight.get() * padProgress.get(),
    opacity: padProgress.get(),
  }));

  // Back closes the pad before it leaves the screen.
  useFocusEffect(
    useCallback(() => {
      if (!padOpen) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setPadOpen(false);
        return true;
      });
      return () => sub.remove();
    }, [padOpen]),
  );

  if (!f) {
    // Editing: the read failed, or the transaction is gone (deleted elsewhere, an old web address) — say so
    // instead of a blank screen (0.6.6). Otherwise it is still loading.
    if (editId !== null && existingQuery.error) {
      return (
        <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
          <LoadError onRetry={() => void existingQuery.reload()} />
        </View>
      );
    }
    if (editId !== null && !existingQuery.loading && existingQuery.data === null) {
      return (
        <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
          <Card>
            <AppText tone="muted">{t('error.transaction.notFound')}</AppText>
          </Card>
        </View>
      );
    }
    if (editMoveId !== null && moveQuery.error) {
      return (
        <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
          <LoadError onRetry={() => void moveQuery.reload()} />
        </View>
      );
    }
    if (editMoveId !== null && !moveQuery.loading && moveQuery.data === null) {
      return (
        <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
          <Card>
            <AppText tone="muted">{t('error.move.notFound')}</AppText>
          </Card>
        </View>
      );
    }
    return <View style={{ flex: 1, backgroundColor: c.background }} />;
  }

  const amount = entryToMinor(f.entry, f.currency);
  const category = categories.find((cat) => cat.id === categoryId) ?? null;
  // Once the part Save asked for is filled, its line is gone for good: emptying the amount again with ⌫ doesn't
  // bring it back without another Save (§4; 0.4.2, B3). Adjusting state while rendering, as React documents.
  if ((missing === 'amount' && amount > 0) || (missing === 'category' && category !== null)) setMissing(null);
  const amountMissing = missing === 'amount' && amount === 0;
  const categoryMissing = missing === 'category' && category === null;
  // Wallets (0.7.0): the default is the wallet Home shows (the main one in "All wallets"); a move's "to" defaults
  // to the first other wallet.
  // A move never leaves a credit card (0.15.0): from a card's view it comes from the main wallet into the card.
  const shownCard = wallets.current?.kind === 'card' ? wallets.current : null;
  const defaultWallet = (f.move && shownCard ? wallets.main?.id : wallets.current?.id) ?? wallets.main?.id ?? null;
  const walletId = f.walletId ?? defaultWallet;
  const toWalletId = f.toWalletId ?? (f.move && shownCard ? shownCard.id : null) ?? wallets.wallets.find((w) => w.id !== walletId)?.id ?? null;
  const walletOf = (id: Id | null): Wallet | null => (id ? (wallets.wallets.find((w) => w.id === id) ?? null) : null);
  const payingCard = walletOf(walletId)?.kind === 'card' ? walletOf(walletId) : null;
  // Paying a card as spending (0.15.0): a category named like a card while a card has no old debt left. It is
  // already counted on the card, so the form offers the move instead.
  const cardLike = (name: string) =>
    /kartu kredit|credit card/i.test(name) ||
    wallets.wallets.some((w) => w.kind === 'card' && w.name !== null && name.toLowerCase().includes(w.name.toLowerCase()));
  const nameOf = (id: Id | null) => {
    const w = walletOf(id);
    return w ? wallets.name(w) : t('wallet.main');
  };
  const canMove = wallets.wallets.length >= 2 && !existing && editMoveId === null;
  const kindValue: CategoryKind | 'MOVE' = f.move ? 'MOVE' : f.kind;
  const today = startOfDay(new Date());
  const yesterday = new Date(today.getTime() - DAY_MS);
  const dateChoice: DateChoice = sameDay(f.day, today) ? 'today' : sameDay(f.day, yesterday) ? 'yesterday' : 'pick';
  const dayLabel =
    dateChoice === 'today' ? t('common.today') : dateChoice === 'yesterday' ? t('common.yesterday') : formatWeekdayDayMonth(f.day, lang);
  const amountColor = amount === 0 ? c.textMuted : f.kind === 'INCOME' ? c.success : c.text;
  const amountText = splitEntry(f.entry, f.currency);
  // The width the number may take: the amount button's width less its padding and the caret.
  const amountRoom = Math.max(0, amountBoxWidth - 2 * spacing.md - 16);
  // From a billion up (0.8.0, owner's option C): "Rp 125,4 triliun" large, the exact number small under it.
  const compact = compactAmount(Number(f.entry.whole || '0'));
  const amountBig = compact ? t(`amount.${compact.unit}`, { n: formatCompactNumber(compact.value, lang) }) : amountText.number;
  const amountSize = entrySize(amountText.symbol, amountBig, amountRoom);
  const amountExact = formatEntry(f.entry, f.currency);

  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  /** Save with something missing: go there and say what to do — calm, no error. */
  const nudge = (what: 'amount' | 'category') => {
    hapticNudge();
    setMissing(what);
    AccessibilityInfo.announceForAccessibility(t(what === 'amount' ? 'tx.amount.needed' : 'tx.category.needed'));
    if (what === 'amount') {
      setPadOpen(true);
      if (!reduceMotion) amountShake.set(shake());
    } else {
      setPadOpen(false);
      scrollRef.current?.scrollTo({
        y: Math.max(0, categoryY.current - spacing.lg),
        animated: !reduceMotion,
      });
      if (!reduceMotion) categoryShake.set(shake());
    }
  };

  /** A move between wallets (0.7.0): changes both balances; Undo puts it back as it was. */
  const saveMove = async () => {
    if (amount === 0) return nudge('amount');
    if (!walletId || !toWalletId || walletId === toWalletId) return fail(new DomainError('move.sameWallet'));
    setBusy(true);
    const input = {
      fromWalletId: walletId,
      toWalletId,
      amount,
      note: f.note,
      occurredAt: occurredAt(f.day, existingMove ? new Date(existingMove.occurred_at) : new Date()),
    };
    try {
      if (existingMove) {
        const before = existingMove;
        await updateMove(db, existingMove.id, input);
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.move.saved'),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await putMove(db, before);
            invalidate();
          },
        });
      } else {
        const id = await createMove(db, input);
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.move.added', { amount: formatMoney(amount, DEFAULT_CURRENCY), from: nameOf(walletId), to: nameOf(toWalletId) }),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await deleteMove(db, id).catch(unlessGone('move.notFound'));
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

  const confirmDeleteMove = () => {
    if (!existingMove) return;
    const body = {
      amount: formatMoney(existingMove.amount, DEFAULT_CURRENCY),
      from: nameOf(existingMove.from_wallet_id),
      to: nameOf(existingMove.to_wallet_id),
    };
    showAlert(t('dialog.deleteMove.title'), t('dialog.deleteMove.body', body), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            const removed = await deleteMove(db, existingMove.id);
            setDeletedMove(existingMove);
            router.back();
            invalidate();
            showToast({
              kind: 'deleted',
              message: t('toast.move.deleted'),
              actionLabel: t('common.undo'),
              onAction: async () => {
                await putMove(db, removed);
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

  const save = async () => {
    if (busy) return;
    if (f.move) return saveMove();
    if (amount === 0) return nudge('amount');
    if (!category) return nudge('category');
    setBusy(true);
    const input = {
      kind: f.kind,
      amount,
      currency: f.currency,
      categoryId: category.id,
      walletId: walletId ?? undefined,
      refund: f.kind === 'EXPENSE' && f.refund,
      note: f.note,
      occurredAt: occurredAt(f.day, existing ? new Date(existing.occurred_at) : new Date()),
    };
    const label = {
      amount: formatMoney(amount, f.currency),
      category: categoryName(category, lang),
    };
    try {
      if (existing) {
        const before = rowOf(existing);
        await updateTransaction(db, existing.id, input);
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.tx.saved'),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await putTransaction(db, before);
            invalidate();
          },
        });
      } else {
        const id = await createTransaction(db, input);
        invalidate();
        hapticSuccess();
        router.back();
        showToast({
          message: t('toast.tx.added', label),
          actionLabel: t('common.undo'),
          onAction: async () => {
            await deleteTransaction(db, id).catch(unlessGone('transaction.notFound'));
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

  const confirmDelete = () => {
    if (!existing) return;
    showAlert(
      t('dialog.deleteTx.title'),
      t('dialog.deleteTx.body', {
        amount: formatMoney(existing.amount, existing.currency),
        category: categoryName(existing.category, lang),
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              const removed = await deleteTransaction(db, existing.id);
              setDeleted(existing);
              router.back();
              invalidate();
              showToast({
                kind: 'deleted',
                message: t('toast.tx.deleted'),
                actionLabel: t('common.undo'),
                onAction: async () => {
                  await putTransaction(db, removed);
                  invalidate();
                },
              });
            } catch (e) {
              fail(e);
            }
          },
        },
      ],
    );
  };

  const pickDate = (choice: DateChoice) => {
    if (choice === 'pick') {
      setSheet('calendar');
      return;
    }
    update({ day: choice === 'today' ? today : yesterday });
    setSheet(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAwareScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        {/* 1. What kind: decides the amount's colour and which categories show. Move (0.7.0) only with two
            wallets or more, and not while editing a transaction (a move has its own editor). */}
        {editMoveId === null ? (
          <SegmentedControl<CategoryKind | 'MOVE'>
            options={[...CATEGORY_KINDS, ...(canMove || f.move ? (['MOVE'] as const) : [])].map((k) => ({
              value: k,
              label: t(`kind.${k}`),
            }))}
            value={kindValue}
            onChange={(k) => {
              if (k === kindValue) return;
              hapticTick();
              if (k === 'MOVE') {
                update({ move: true });
                return;
              }
              setPickedId(null);
              update({ move: false, kind: k, categoryId: k === f.kind ? f.categoryId : null });
            }}
          />
        ) : null}

        {/* 2. The amount: big and centred, like a payment screen. Tap it to open (or close) the pad. */}
        <Touchable
          onPress={() => {
            hapticTick();
            setPadOpen((open) => !open);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${t('tx.amount')}: ${formatMoney(amount, f.currency)}`}
          accessibilityHint={t('tx.amount.a11yHint')}
          accessibilityState={{ expanded: padOpen }}
          onLayout={(e) => setAmountBoxWidth(e.nativeEvent.layout.width)}
          style={({ pressed, hovered }) => ({
            alignItems: 'center',
            gap: spacing.sm,
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: pressed || hovered ? c.track : 'transparent',
          })}
        >
          <Animated.View
            style={[
              {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                // One height for every size, so the screen doesn't jump as the number steps down.
                height: AMOUNT_SIZE + 8,
                maxWidth: '100%',
              },
              amountShakeStyle,
            ]}
          >
            <View
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={amountExact}
              style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}
            >
              {/* The symbol is smaller than the number (0.7.3) and the number steps down when it gets long:
                  nothing is ever cut off with "…". */}
              <AppText
                maxFontSizeMultiplier={1.15}
                style={{
                  fontFamily: fonts.extrabold,
                  fontSize: Math.round(amountSize * 0.55),
                  lineHeight: AMOUNT_SIZE + 8,
                  color: amountColor,
                }}
              >
                {amountText.symbol}
              </AppText>
              <AppText
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={{
                  flexShrink: 1,
                  fontFamily: fonts.extrabold,
                  fontSize: amountSize,
                  lineHeight: AMOUNT_SIZE + 8,
                  color: amountColor,
                }}
              >
                {amountBig}
              </AppText>
            </View>
            {padOpen ? <Caret color={c.primaryText} /> : null}
          </Animated.View>
          {compact ? (
            <AppText
              importantForAccessibility="no"
              accessibilityElementsHidden
              numberOfLines={1}
              style={{
                marginTop: -spacing.xs,
                fontFamily: fonts.bold,
                fontSize: fitFontSize(amountExact, amountRoom, 15),
                fontVariant: ['tabular-nums'],
                color: c.textMuted,
              }}
            >
              {amountExact}
            </AppText>
          ) : null}
          <View
            style={{
              width: '60%',
              height: 2,
              borderRadius: 1,
              backgroundColor: padOpen ? c.primaryText : c.border,
            }}
          />
          {amountMissing ? (
            <AppText variant="label" style={{ color: c.primaryText }}>
              {t('tx.amount.needed')}
            </AppText>
          ) : !padOpen ? (
            <AppText variant="caption" tone="muted">
              {amount === 0 ? t('tx.amount.tap') : t('tx.amount.tapChange')}
            </AppText>
          ) : null}
        </Touchable>

        {f.move ? (
          <View style={{ gap: spacing.sm }}>
            <WalletCard
              label={t('move.from')}
              wallet={walletOf(walletId)}
              name={nameOf(walletId)}
              balance={walletId ? (wallets.balances.get(walletId) ?? 0) : 0}
              oldDebt={walletId ? (wallets.oldDebt.get(walletId) ?? 0) : 0}
              after={existingMove || amount === 0 ? null : -amount}
              onPress={() => {
                setPadOpen(false);
                setWalletSheet('from');
              }}
            />
            <IconButton
              icon="swap-vertical"
              tone="primary"
              size="lg"
              label={t('move.swap')}
              style={{ alignSelf: 'center' }}
              onPress={() => {
                hapticTick();
                if (walletOf(toWalletId)?.kind === 'card') return fail(new DomainError('move.fromCard'));
                update({ walletId: toWalletId, toWalletId: walletId });
              }}
            />
            <WalletCard
              label={t('move.to')}
              wallet={walletOf(toWalletId)}
              name={nameOf(toWalletId)}
              balance={toWalletId ? (wallets.balances.get(toWalletId) ?? 0) : 0}
              oldDebt={toWalletId ? (wallets.oldDebt.get(toWalletId) ?? 0) : 0}
              after={existingMove || amount === 0 ? null : amount}
              onPress={() => {
                setPadOpen(false);
                setWalletSheet('to');
              }}
            />
            <AppText variant="caption" tone="muted">
              {countMoves ? t('move.hint.counted') : t('move.hint')}
            </AppText>
          </View>
        ) : (
          <>
            {wallets.wallets.length > 1 ? (
              <WalletCard
                label={f.kind === 'INCOME' ? t('tx.wallet.into') : t('tx.wallet.payFrom')}
                wallet={walletOf(walletId)}
                name={nameOf(walletId)}
                onPress={() => {
                  setPadOpen(false);
                  setWalletSheet('from');
                }}
              />
            ) : null}
            {payingCard && f.kind === 'EXPENSE'
              ? (() => {
                  const cycle = statementFor(payingCard, localDayKey(f.day));
                  return (
                    <AppText variant="caption" tone="muted" style={{ marginTop: -spacing.sm }}>
                      {t('tx.cardStatement', { closes: formatDayMonth(dayDate(cycle.closes), lang), due: formatDayMonth(dayDate(cycle.due), lang) })}
                    </AppText>
                  );
                })()
              : null}

            {/* 3. Category. Picking one puts the pad away: the amount is done. */}
            <View onLayout={(e) => (categoryY.current = e.nativeEvent.layout.y)}>
              <FormField label={t('tx.category')} message={categoryMissing ? t('tx.category.needed') : null}>
                <Animated.View
                  accessibilityRole="radiogroup"
                  style={[
                    {
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      marginHorizontal: -4,
                    },
                    categoryShakeStyle,
                  ]}
                >
                  {categories.map((cat) => {
                    const selected = cat.id === categoryId;
                    const name = categoryName(cat, lang);
                    return (
                      <View key={cat.id} style={{ width: '25%', padding: 4 }}>
                        <Touchable
                          onPress={() => {
                            hapticTick();
                            setPickedId(null);
                            setPadOpen(false);
                            update({ categoryId: cat.id });
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={name}
                          style={({ pressed, hovered }) => ({
                            alignItems: 'center',
                            gap: 4,
                            paddingVertical: spacing.sm,
                            paddingHorizontal: 2,
                            borderRadius: radius.md,
                            borderWidth: 1.5,
                            borderColor: selected ? c.primaryText : 'transparent',
                            backgroundColor: selected || pressed || hovered ? c.track : 'transparent',
                          })}
                        >
                          <CategoryBadge icon={cat.icon} tint={cat.tint} />
                          <AppText variant="caption" numberOfLines={2} style={{ textAlign: 'center' }}>
                            {name}
                          </AppText>
                        </Touchable>
                      </View>
                    );
                  })}
                  <View style={{ width: '25%', padding: 4 }}>
                    <Touchable
                      onPress={() => {
                        setPadOpen(false);
                        router.push({
                          pathname: '/category/edit',
                          params: { kind: f.kind, pick: '1' },
                        });
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={t('screen.newCategory')}
                      style={({ pressed, hovered }) => ({
                        alignItems: 'center',
                        gap: 4,
                        paddingVertical: spacing.sm,
                        borderRadius: radius.md,
                        backgroundColor: pressed || hovered ? c.track : 'transparent',
                      })}
                    >
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: 1.5,
                          borderStyle: 'dashed',
                          borderColor: c.outline,
                        }}
                      >
                        <Icon name="add" size={20} color={c.text} />
                      </View>
                      <AppText variant="caption" style={{ textAlign: 'center' }}>
                        {t('tx.newCategory')}
                      </AppText>
                    </Touchable>
                  </View>
                </Animated.View>
                {/* Only once the read has landed: while it is still loading, "no categories" would be a lie (0.5.0). */}
                {active !== undefined && categories.length === 0 ? (
                  <AppText variant="caption" tone="muted">
                    {t('tx.noCategories')}
                  </AppText>
                ) : null}
              </FormField>
            </View>

            {(() => {
              // Paying a card as spending (0.15.0): offer the move instead (never while its old debt is unpaid).
              const card = wallets.wallets.find((w) => w.kind === 'card' && (wallets.oldDebt.get(w.id) ?? 0) === 0 && w.id !== walletId);
              if (existing || f.kind !== 'EXPENSE' || payingCard || !card || !category || !cardLike(categoryName(category, lang))) return null;
              return (
                <Card style={{ gap: spacing.sm }}>
                  <AppText variant="body">{t('tx.payCard.hint')}</AppText>
                  <Button
                    label={t('tx.payCard.action')}
                    kind="soft"
                    size="sm"
                    icon="swap-horizontal"
                    onPress={() => {
                      hapticTick();
                      update({ move: true, toWalletId: card.id, categoryId: null });
                    }}
                  />
                </Card>
              );
            })()}

            {f.kind === 'EXPENSE' ? (
              <View style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 }}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {t('tx.refund')}
                  </AppText>
                  <Switch
                    value={f.refund}
                    onValueChange={(refund) => update({ refund })}
                    disabled={existing?.old_debt_card_id != null}
                    accessibilityLabel={t('tx.refund')}
                    trackColor={{ false: c.track, true: c.primary }}
                    thumbColor={c.surface}
                  />
                </View>
                <AppText variant="caption" tone="muted">
                  {t('tx.refund.hint')}
                </AppText>
              </View>
            ) : null}
          </>
        )}

        {existing ? <Button label={t('common.delete')} kind="danger" icon="trash-outline" onPress={confirmDelete} /> : null}
        {existingMove ? <Button label={t('common.delete')} kind="danger" icon="trash-outline" onPress={confirmDeleteMove} /> : null}
      </KeyboardAwareScrollView>

      {/* Pinned to the bottom: the day and note, the pad (only when asked for), Save. Rides on the keyboard while
          typing a note. */}
      <KeyboardStickyView offset={{ opened: insets.bottom }}>
        <View
          style={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: (keyboardFitted ? 0 : insets.bottom) + spacing.md,
            backgroundColor: c.surface,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            boxShadow: `0px -6px 18px ${c.shadow}`,
          }}
        >
          {/* 4. The day and the note, docked here since 0.10.0 (owner's option B3) so a note is always in reach: above
              the pad while the amount is typed, on the keyboard while the note is. The day is a calendar leaf (month
              and day), so it never squeezes the note. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md }}>
            <DateLeaf
              day={f.day}
              label={t('tx.date.change', { date: dayLabel })}
              onPress={() => {
                setPadOpen(false);
                setSheet('date');
              }}
            />
            <TextField
              style={{ flex: 1 }}
              leading={<Icon name="create-outline" size={18} color={c.textMuted} />}
              value={f.note}
              onChangeText={(note) => update({ note })}
              placeholder={f.move ? t('move.note.placeholder') : t('tx.note.placeholder')}
              accessibilityLabel={t('tx.note')}
              maxLength={NOTE_MAX_LENGTH}
              returnKeyType="done"
              onFocus={() => setPadOpen(false)}
            />
          </View>
          {/* Always mounted (so its height is known), revealed bottom-up; out of reach while closed. */}
          <Animated.View
            style={[{ overflow: 'hidden', pointerEvents: padOpen ? 'auto' : 'none' }, padStyle]}
            accessibilityElementsHidden={!padOpen}
            importantForAccessibility={padOpen ? 'auto' : 'no-hide-descendants'}
          >
            <View
              onLayout={(e) => padHeight.set(e.nativeEvent.layout.height)}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                paddingBottom: spacing.md,
              }}
            >
              <NumberPad
                currency={f.currency}
                onKey={(key) => update((prev) => ({ entry: pressKey(prev.entry, key, prev.currency) }))}
                onQuick={(minor) => update((prev) => ({ entry: minorToEntry(minor, prev.currency) }))}
                onHide={() => setPadOpen(false)}
              />
            </View>
          </Animated.View>
          <Button label={f.move ? t('move.save') : t('common.save')} onPress={save} loading={busy} />
        </View>
      </KeyboardStickyView>

      {walletSheet && (
        <WalletSheet
          title={walletSheet === 'to' ? t('move.to') : f.move ? t('move.from') : f.kind === 'INCOME' ? t('tx.wallet.into') : t('tx.wallet.payFrom')}
          wallets={wallets.wallets}
          balances={wallets.balances}
          oldDebt={wallets.oldDebt}
          selected={walletSheet === 'to' ? toWalletId : walletId}
          exclude={walletSheet === 'to' ? walletId : null}
          noCards={f.move && walletSheet === 'from'}
          reveals={(choice) => wallets.isAll || choice === wallets.current?.id}
          onClose={() => setWalletSheet(null)}
          onPick={(choice) => {
            if (choice === 'all') return;
            if (walletSheet === 'to') update({ toWalletId: choice });
            // Picking the "to" wallet as "from" swaps them, so a move never goes to itself (unless the other is a card,
            // which never sends a move: then "to" goes back to its default).
            else
              update({
                walletId: choice,
                toWalletId: choice === toWalletId ? (walletOf(walletId)?.kind === 'card' ? null : walletId) : toWalletId,
              });
            setWalletSheet(null);
          }}
        />
      )}

      {sheet === 'date' && (
        <ChoiceSheet<DateChoice>
          title={t('tx.date.title')}
          options={[
            {
              key: 'today',
              label: t('common.today'),
              detail: formatWeekdayDayMonth(today, lang),
            },
            {
              key: 'yesterday',
              label: t('common.yesterday'),
              detail: formatWeekdayDayMonth(yesterday, lang),
            },
            {
              key: 'pick',
              label: t('tx.date.pick'),
              detail: dateChoice === 'pick' ? formatWeekdayDayMonth(f.day, lang) : undefined,
            },
          ]}
          value={dateChoice}
          onClose={() => setSheet(null)}
          onPick={pickDate}
        />
      )}
      {sheet === 'calendar' && (
        <DatePickerSheet
          value={f.day}
          title={t('tx.date.title')}
          onClose={() => setSheet(null)}
          onPick={(day) => {
            update({ day: startOfDay(day) });
            setSheet(null);
          }}
        />
      )}
    </View>
  );
}

/**
 * A wallet as one tappable card in the form (0.7.0): the label (Pay from, Into, From, To), its badge and name, and
 * for a move its balance now and after (dotted out unless the eye is open).
 */
function WalletCard({
  label,
  wallet,
  name,
  balance,
  oldDebt = 0,
  after,
  onPress,
}: {
  label: string;
  wallet: Wallet | null;
  name: string;
  balance?: number;
  /** A card's old debt left (0.15.0), so it reads what it owes. */
  oldDebt?: number;
  /** The change a new move makes (− from, + to); null = no preview. */
  after?: number | null;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const text = (fmt: (n: number, cur: Currency) => string, b: number) =>
    wallet ? walletAmountText(wallet, b, owedFromBalance(b, oldDebt), (n) => fmt(n, DEFAULT_CURRENCY), translator) : fmt(b, DEFAULT_CURRENCY);
  return (
    <Touchable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}`}
      style={({ pressed, hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 56,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: c.border,
        backgroundColor: pressed || hovered ? c.track : c.surface,
      })}
    >
      {wallet ? <CategoryBadge icon={wallet.icon} tint={wallet.tint} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption" tone="muted">
          {label}
        </AppText>
        <AppText variant="heading" numberOfLines={1}>
          {name}
        </AppText>
        {balance !== undefined ? (
          <AmountText variant="caption" tone={after && after > 0 ? 'success' : 'muted'}>
            {(fmt) => (after ? `${text(fmt, balance)} \u2192 ${text(fmt, balance + after)}` : text(fmt, balance))}
          </AmountText>
        ) : null}
      </View>
      <Icon name="chevron-down" size={16} color={c.textMuted} />
    </Touchable>
  );
}

/**
 * The day as a calendar leaf (0.10.0, owner's option B3): the month on a band in the theme's colour, the day under
 * it, the size of the note field beside it. Opens the day choices; screen readers hear "Today" or the date.
 */
function DateLeaf({ day, label, onPress }: { day: Date; label: string; onPress: () => void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { lang } = useT();
  return (
    <Touchable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed, hovered }) => ({
        width: LEAF_SIZE,
        height: LEAF_SIZE,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: c.border,
        overflow: 'hidden',
        backgroundColor: pressed || hovered ? c.track : c.surface,
      })}
    >
      {/* The month at the spec's smallest size, in ordinary letters (0.14.1, audit I5/T4: it was 9 px capitals). */}
      <View style={{ height: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary }}>
        <AppText variant="caption" maxFontSizeMultiplier={1} style={{ fontSize: 12, lineHeight: 15, color: c.onPrimary }}>
          {MONTHS_SHORT[lang][day.getMonth()]}
        </AppText>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="heading" style={{ fontSize: 17, lineHeight: 20 }}>
          {day.getDate()}
        </AppText>
      </View>
    </Touchable>
  );
}
