import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { Touchable } from '@/components/Touchable';
import type { BackupFile } from '@/db/backupRepository';
import { currentCounts, readSavedBackup, transactionsSince } from '@/db/backupHistoryRepository';
import type { Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { useDb, useDbQuery } from '@/hooks/useDbQuery';
import { useT, type MessageKey } from '@/i18n';
import { formatDayMonth, formatDayMonthYear } from '@/i18n/dates';
import { pendingRestoreFile, restoreBackup, RESTORE_UNDO_DAYS, setPendingRestoreFile } from '@/services/backup';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { backupCounts, backupWhen, hasContent, restoreDiff, type RestoreDiffRow } from '@/utils/backupHistory';
import { errorAlert } from '@/utils/errorMessage';

const ROW_LABEL: Record<RestoreDiffRow['key'], MessageKey> = {
  transactions: 'restore.row.transactions',
  categories: 'restore.row.categories',
  wallets: 'restore.row.wallets',
  shares: 'restore.row.shares',
  payments: 'restore.row.payments',
  bills: 'restore.row.bills',
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Check first" (0.13.0, §11; the owner's option B): before a restore replaces everything, the account now and after,
 * what will be gone, and the copy kept first. The button works only once "I understand" is ticked. The backup is a
 * saved one (`id`) or a picked file (`source=file`, waiting in memory: `setPendingRestoreFile`).
 */
export default function RestoreReviewScreen() {
  const translator = useT();
  const { t, tp, lang } = translator;
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const db = useDb();
  const { id, source } = useLocalSearchParams<{ id?: string; source?: string }>();
  const fromFile = source === 'file';

  const load = useCallback(
    async (d: Db) => {
      const backup: BackupFile | null = fromFile ? pendingRestoreFile() : id ? await readSavedBackup(d, id) : null;
      if (!backup) throw new DomainError('backup.notFound');
      const [now, lost] = await Promise.all([currentCounts(d), transactionsSince(d, backup.exportedAt)]);
      // "Undo restore" stays offered this long after the restore (the safety copy, §11).
      const undoUntil = new Date(Date.now() + RESTORE_UNDO_DAYS * DAY_MS);
      return { backup, now, after: backupCounts(backup), lost, undoUntil };
    },
    [fromFile, id],
  );
  const { data, error, reload } = useDbQuery(load);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  // A picked file waits only while this screen is open.
  useEffect(
    () => () => {
      if (fromFile) setPendingRestoreFile(null);
    },
    [fromFile],
  );

  const restore = async () => {
    if (!data) return;
    setBusy(true);
    try {
      await restoreBackup(db, data.backup);
      showToast({ message: t('toast.backup.restored') });
      router.back();
    } catch (e) {
      const { title, message } = errorAlert(e, translator);
      showAlert(title, message);
    } finally {
      setBusy(false);
    }
  };

  if (error && !data) {
    const gone = error instanceof DomainError && error.code === 'backup.notFound';
    return (
      <View style={{ flex: 1, padding: spacing.lg, backgroundColor: c.background }}>
        {gone ? (
          <Card>
            <AppText tone="muted">{t('error.backup.notFound')}</AppText>
          </Card>
        ) : (
          <LoadError onRetry={() => void reload()} />
        )}
      </View>
    );
  }
  if (!data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background }}>
        <ActivityIndicator color={c.textMuted} />
      </View>
    );
  }

  const amber = theme.tints.amber;
  const mint = theme.tints.mint;
  const made = new Date(data.backup.exportedAt);
  const keepsCopy = hasContent(data.now);
  const rows = restoreDiff(data.now, data.after);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + 150 }}>
        <View style={{ paddingHorizontal: spacing.xs, gap: 2 }}>
          <AppText variant="caption" tone="muted">
            {t(fromFile ? 'restore.review.ofFile' : 'restore.review.of')}
          </AppText>
          <AppText variant="title" accessibilityRole="header">{backupWhen(data.backup.exportedAt, translator)}</AppText>
        </View>

        <Card padded={false} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}>
          <View style={{ flexDirection: 'row', paddingVertical: spacing.sm }}>
            <AppText variant="caption" tone="muted" style={{ flex: 1.4 }}>
              {t('restore.col.data')}
            </AppText>
            <AppText variant="caption" tone="muted" style={{ flex: 1, textAlign: 'right' }}>
              {t('restore.col.now')}
            </AppText>
            <AppText variant="caption" tone="muted" style={{ flex: 1, textAlign: 'right' }}>
              {t('restore.col.after')}
            </AppText>
          </View>
          {rows.map((r) => {
            const changed = r.now !== r.after;
            return (
              <View
                key={r.key}
                accessible
                accessibilityLabel={t('restore.row.a11y', { what: t(ROW_LABEL[r.key]), now: r.now, after: r.after })}
                style={{ flexDirection: 'row', paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: c.border }}
              >
                <AppText style={{ flex: 1.4 }}>{t(ROW_LABEL[r.key])}</AppText>
                <AppText tone="muted" style={{ flex: 1, textAlign: 'right' }}>
                  {String(r.now)}
                </AppText>
                <AppText variant="label" style={{ flex: 1, textAlign: 'right', color: changed ? amber.ink : c.text }}>
                  {String(r.after)}
                </AppText>
              </View>
            );
          })}
        </Card>

        <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: amber.fill }}>
          <Icon name="warning-outline" size={20} color={amber.ink} />
          <AppText variant="caption" style={{ flex: 1, color: amber.ink }}>
            {data.lost > 0
              ? t('restore.warning.lost', { transactions: tp('count.transactions', data.lost), date: formatDayMonth(made, lang) })
              : t('restore.warning')}
          </AppText>
        </View>

        {keepsCopy ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: mint.fill }}>
            <Icon name="shield-checkmark-outline" size={20} color={mint.ink} />
            <AppText variant="caption" style={{ flex: 1, color: mint.ink }}>
              {t('restore.safety', { date: formatDayMonthYear(data.undoUntil, lang) })}
            </AppText>
          </View>
        ) : null}

        <Touchable
          onPress={() => setAgreed((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          accessibilityLabel={t('restore.agree')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs }}
        >
          <Icon name={agreed ? 'checkbox' : 'square-outline'} size={26} color={agreed ? c.primaryText : c.outline} />
          <AppText style={{ flex: 1 }}>{t('restore.agree')}</AppText>
        </Touchable>
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          paddingBottom: insets.bottom + spacing.md,
          backgroundColor: c.background,
          gap: spacing.xs,
        }}
      >
        <Button label={t('restore.go')} icon="arrow-undo-outline" disabled={!agreed || busy} loading={busy} onPress={() => void restore()} />
        <Button label={t('common.cancel')} kind="ghost" disabled={busy} onPress={() => router.back()} />
      </View>
    </View>
  );
}
