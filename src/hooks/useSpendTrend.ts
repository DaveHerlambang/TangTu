import { useCallback, useMemo } from 'react';

import type { Db } from '@/db/db';
import { firstTransactionAt, listTransactions } from '@/db/transactionsRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { usePeriodSettings } from '@/hooks/usePeriodSettings';
import { periodEnd, periodKey, periodStart } from '@/utils/format';
import { trendKeys, trendPoints, type TrendPoint } from '@/utils/summary';
import type { Id } from '@/types/models';
import { DEFAULT_CURRENCY } from '@/utils/money';

/**
 * The trend's data (§9.2): up to 6 periods ending at `shown`, starting at the first period with data —
 * of every transaction, or of one category; of the shown wallet (0.7.0: `wallet.walletId`, undefined = every
 * wallet; nothing is read until `wallet.ready`). `points` is undefined while loading and empty when there's no
 * data at all.
 */
export function useSpendTrend(
  shown: string,
  categoryId?: Id,
  wallet: { walletId?: Id; ready: boolean } = { ready: true },
): { points: TrendPoint[] | undefined; current: string } {
  const { walletId, ready } = wallet;
  const { startDay, currentKey } = usePeriodSettings();
  const currency = DEFAULT_CURRENCY;
  const current = currentKey();

  const load = useCallback(
    async (db: Db) => {
      if (!ready) return undefined;
      const first = await firstTransactionAt(db, categoryId, walletId);
      const keys = trendKeys(shown, current, first ? periodKey(new Date(first), startDay) : null);
      if (keys.length === 0) return { keys, rows: [] };
      const rows = await listTransactions(db, {
        start: periodStart(keys[0], startDay).toISOString(),
        end: periodEnd(keys[keys.length - 1], startDay).toISOString(),
        categoryId,
        walletId,
      });
      return { keys, rows };
    },
    [shown, current, startDay, categoryId, walletId, ready],
  );
  const { data } = useDbQuery(load);
  const points = useMemo(() => (data ? trendPoints(data.rows, currency, data.keys, startDay) : undefined), [data, currency, startDay]);
  return { points, current };
}
