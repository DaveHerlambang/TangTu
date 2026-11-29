import { Stack, useLocalSearchParams } from 'expo-router';

import { TransactionForm } from '@/components/TransactionForm';
import { useT } from '@/i18n';

/** Add a transaction (§4). `?kind=INCOME` opens on Income, `?kind=MOVE` on Move (0.7.0: money between wallets). */
export default function NewTransactionScreen() {
  const { t } = useT();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t(kind === 'MOVE' ? 'move.money' : 'screen.newTransaction') }} />
      <TransactionForm editId={null} initialKind={kind === 'INCOME' ? 'INCOME' : kind === 'MOVE' ? 'MOVE' : 'EXPENSE'} />
    </>
  );
}
