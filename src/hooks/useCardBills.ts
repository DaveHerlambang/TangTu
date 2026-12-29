import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { addActivity } from '@/db/activityRepository';
import { billPaymentsByIds, listBills, recordBillDues } from '@/db/billsRepository';
import { unlessGone } from '@/db/errors';
import { deleteTransaction } from '@/db/transactionsRepository';
import { isCard, listWallets } from '@/db/walletsRepository';
import { useDb } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { showToast } from '@/store/useToastStore';
import type { Id } from '@/types/models';
import { dayDate, unrecordedDues } from '@/utils/bills';
import { localDayKey } from '@/utils/format';
import { formatMoney } from '@/utils/money';
import { walletName } from '@/utils/walletNames';

/** How often, at most, the app looks for card bills to record (on opening it and on coming back to it). */
const CHECK_GAP_MS = 5 * 60 * 1000;
/** Noon on a due day (ISO UTC): the recorded expense's time, safely inside its day. */
const noonOf = (day: string) => new Date(dayDate(day).getTime() + 12 * 3_600_000).toISOString();

/**
 * Bills paid with a credit card are recorded by themselves (0.15.0, owner 2026-12-15; §4 "Kartu kredit"): when the app
 * opens or comes back, every due day of a bill on a card up to today that isn't recorded yet becomes an expense on the
 * card, dated on its due day, in the bill's category. The database records each day once, even from two devices, and
 * never a day before the bill's recorded-through day, so a recorded day deleted by hand (or undone) stays deleted. A
 * toast says what was recorded, with Undo; the bell keeps it. Offline: the next open tries again.
 */
export function useCardBills() {
  const db = useDb();
  const translator = useT();
  const say = useRef(translator);
  useEffect(() => {
    say.current = translator;
  }, [translator]);

  useEffect(() => {
    let alive = true;
    let running = false;
    let lastCheck = 0;

    const check = async () => {
      if (running || Date.now() - lastCheck < CHECK_GAP_MS) return;
      running = true;
      lastCheck = Date.now();
      try {
        const today = localDayKey(new Date());
        const [wallets, bills] = await Promise.all([listWallets(db, { includeArchived: true }), listBills(db)]);
        const cards = new Map(wallets.filter(isCard).map((w) => [w.id, w]));
        if (cards.size === 0) return;
        const made: { id: Id; name: string; amount: number; day: string; cardId: Id }[] = [];
        for (const bill of bills) {
          const card = bill.wallet_id ? cards.get(bill.wallet_id) : undefined;
          if (!card || !bill.category_id) continue;
          const dues = unrecordedDues(bill, today);
          if (dues.length === 0) continue;
          const ids = await recordBillDues(
            db,
            bill.id,
            dues.map((d) => ({ due: d.day, amount: d.amount, occurredAt: noonOf(d.day), note: bill.name })),
            today,
          );
          if (ids.length === 0) continue;
          for (const p of await billPaymentsByIds(db, ids))
            made.push({ id: p.id, name: bill.name, amount: p.amount, day: p.bill_due, cardId: card.id });
        }
        if (made.length === 0 || !alive) return;
        useAppStore.getState().invalidateData();
        const tr = say.current;
        const money = (n: number) => formatMoney(n, 'IDR');
        // The bell keeps what was recorded, one message per card.
        for (const cardId of new Set(made.map((m) => m.cardId))) {
          const card = cards.get(cardId);
          const items = made.filter((m) => m.cardId === cardId);
          if (!card) continue;
          await addActivity(
            db,
            'card_recorded',
            { cardId, card: walletName(card, tr), items: items.map(({ name, amount, day }) => ({ name, amount, day })) },
            { dedupeKey: `card_recorded:${items[0].id}` },
          ).catch(() => undefined);
        }
        const first = made[0];
        const firstCard = cards.get(first.cardId);
        showToast({
          message:
            made.length === 1 && firstCard
              ? tr.t('toast.card.recorded', { name: first.name, amount: money(first.amount), card: walletName(firstCard, tr) })
              : tr.tp('toast.card.recordedMany', made.length),
          actionLabel: tr.t('common.undo'),
          onAction: async () => {
            for (const m of made) await deleteTransaction(db, m.id).catch(unlessGone('transaction.notFound'));
            useAppStore.getState().invalidateData();
          },
        });
      } catch {
        // Offline, signed out on the way, or the database without the 0.15.0 migration: the next check tries again.
      } finally {
        running = false;
      }
    };

    void check();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [db]);
}
