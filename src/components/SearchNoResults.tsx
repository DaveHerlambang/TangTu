import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import type { TransactionSearch } from '@/hooks/useTransactionSearch';
import { useT } from '@/i18n';
import { spacing } from '@/theme/themes';

/**
 * A search that found nothing (0.14.1, audit I14: it was a dead end): says so, and offers the next step when a filter
 * narrows it — search all time, or every category.
 */
export function SearchNoResults({ search }: { search: TransactionSearch }) {
  const { t } = useT();
  const narrowTime = search.range !== 'all';
  const narrowCategory = search.picked.length > 0;
  return (
    <View style={{ gap: spacing.md }}>
      <AppText tone="muted" accessibilityLiveRegion="polite">
        {t('search.none')}
      </AppText>
      {narrowTime || narrowCategory ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {narrowTime ? <Button kind="soft" size="sm" icon="time-outline" label={t('search.none.allTime')} onPress={() => search.setRange('all')} /> : null}
          {narrowCategory ? (
            <Button kind="soft" size="sm" icon="close" label={t('search.none.anyCategory')} onPress={() => search.picked.forEach(search.toggleCategory)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
