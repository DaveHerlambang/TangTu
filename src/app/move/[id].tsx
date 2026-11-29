import { Stack, useLocalSearchParams } from 'expo-router';

import { TransactionForm } from '@/components/TransactionForm';
import { useT } from '@/i18n';

/** Edit (or delete) a move between wallets (0.7.0): the transaction form in its Move mode. */
export default function EditMoveScreen() {
  const { t } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('screen.editMove') }} />
      <TransactionForm editId={null} editMoveId={id ?? ''} />
    </>
  );
}
