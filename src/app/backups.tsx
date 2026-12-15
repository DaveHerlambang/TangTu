import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';
import { LoadError } from '@/components/LoadError';
import { Touchable } from '@/components/Touchable';
import type { BackupFile } from '@/db/backupRepository';
import { deleteSavedBackup, listBackups, putBackSavedBackup, type SavedBackup } from '@/db/backupHistoryRepository';
import { useDb, useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { exportBackup, exportSavedBackup, pickBackup, prepareBackup, saveToDatabase, setPendingRestoreFile } from '@/services/backup';
import { showAlert } from '@/store/useDialogStore';
import { showToast } from '@/store/useToastStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { AUTO_BACKUP_DAYS, BACKUP_KEEP_DAYS, backupWhen, type BackupCounts } from '@/utils/backupHistory';
import { errorAlert } from '@/utils/errorMessage';
import { formatBackupAge } from '@/utils/format';

/**
 * Backups (0.13.0, §11; the owner's option B): the backups kept in the account's database, newest first. Pick one
 * and the bar at the bottom saves it as a JSON file, restores it (after the review on `backup/restore`) or deletes
 * it (asks first, then Undo). "Back up now" shows what will be saved before it saves it. A JSON file can still be
 * restored or made, from "Use a JSON file".
 */
export default function BackupsScreen() {
  const translator = useT();
  const { t, tp } = translator;
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const db = useDb();
  const { data: backups, error, reload } = useDbQuery(useCallback((d) => listBackups(d), []));
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<'prepare' | 'save' | 'export' | 'delete' | 'file' | null>(null);
  const [confirm, setConfirm] = useState<{ backup: BackupFile; counts: BackupCounts } | null>(null);
  const [fileSheet, setFileSheet] = useState(false);

  // The newest is picked until the user picks another (or the picked one is gone).
  const selected = backups?.find((b) => b.id === picked) ?? backups?.[0] ?? null;

  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  const run = async (what: NonNullable<typeof busy>, task: () => Promise<void>) => {
    setBusy(what);
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  /** Reads the data first, so the question can say what will be saved (§11: always ask before a backup). */
  const askBackup = () => run('prepare', async () => setConfirm(await prepareBackup(db)));

  const doBackup = () => {
    const ready = confirm;
    setConfirm(null);
    if (!ready) return;
    void run('save', async () => {
      const id = await saveToDatabase(db, ready.backup, 'manual');
      setPicked(id);
      await reload();
      showToast({ message: t('toast.backup.saved') });
    });
  };

  const doExport = (b: SavedBackup) => run('export', () => exportSavedBackup(db, b.id, t('settings.backup.shareTitle')));

  /** Deletes asks first (§5), then still offers Undo: the backup comes back with its id and date. */
  const doDelete = (b: SavedBackup) => {
    const remove = () =>
      void run('delete', async () => {
        const row = await deleteSavedBackup(db, b.id);
        await reload();
        showToast({
          kind: 'deleted',
          message: t('toast.backup.deleted'),
          actionLabel: t('common.undo'),
          onAction: async () => {
            try {
              await putBackSavedBackup(db, row);
              setPicked(row.id);
            } catch (e) {
              fail(e);
            } finally {
              await reload();
            }
          },
        });
      });
    showAlert(t('dialog.deleteBackup.title'), t('dialog.deleteBackup.body', { when: backupWhen(b.createdAt, translator) }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: remove },
    ]);
  };

  const restoreFromFile = () => {
    setFileSheet(false);
    void run('file', async () => {
      const file = await pickBackup();
      if (!file) return;
      setPendingRestoreFile(file.backup);
      router.push({ pathname: '/backup/restore', params: { source: 'file' } });
    });
  };

  const exportNow = () => {
    setFileSheet(false);
    void run('file', () => exportBackup(db, t('settings.backup.shareTitle')));
  };

  const countsLine = (n: BackupCounts) => [tp('count.transactions', n.transactions), tp('count.categories', n.categories)].join(' · ');
  const kindLabel = (b: SavedBackup) => (b.kind === 'auto' ? t('backups.kind.auto') : b.kind === 'before_restore' ? t('backups.kind.beforeRestore') : null);
  const BAR = 132;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: (selected ? BAR : 0) + insets.bottom + spacing.xl }}
      >
        <Button label={t('backups.now')} icon="cloud-upload-outline" loading={busy === 'prepare' || busy === 'save'} disabled={busy !== null} onPress={() => void askBackup()} />

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xs, marginTop: spacing.sm }}>
          <AppText variant="label" tone="muted">
            {t('backups.pick')}
          </AppText>
          <Touchable onPress={() => setFileSheet(true)} disabled={busy !== null} accessibilityRole="button" hitSlop={10}>
            {busy === 'file' ? (
              <ActivityIndicator size="small" color={c.textMuted} />
            ) : (
              <AppText variant="label" style={{ color: c.primaryText }}>
                {t('backups.useFile')}
              </AppText>
            )}
          </Touchable>
        </View>

        {error ? <LoadError onRetry={() => void reload()} /> : null}
        {backups && backups.length === 0 ? (
          <Card>
            <AppText tone="muted">{t('backups.empty', { days: AUTO_BACKUP_DAYS })}</AppText>
          </Card>
        ) : null}
        {!backups && !error ? <ActivityIndicator color={c.textMuted} style={{ marginTop: spacing.lg }} /> : null}

        <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
          {(backups ?? []).map((b) => {
            const on = b.id === selected?.id;
            const when = backupWhen(b.createdAt, translator);
            const kind = kindLabel(b);
            const detail = kind ? `${kind} · ${countsLine(b.counts)}` : countsLine(b.counts);
            const age = formatBackupAge(b.createdAt, translator);
            return (
              <Touchable
                key={b.id}
                onPress={() => setPicked(b.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t('backups.item', { when, detail, age })}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.md,
                  borderRadius: radius.md,
                  borderWidth: 1.5,
                  borderColor: on ? c.primaryText : c.surface,
                  backgroundColor: pressed ? c.track : c.surface,
                })}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    borderWidth: 2,
                    borderColor: on ? c.primaryText : c.outline,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primaryText }} /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="label">{when}</AppText>
                  <AppText variant="caption" tone="muted">
                    {detail}
                  </AppText>
                </View>
                <AppText variant="caption" tone="muted">
                  {age}
                </AppText>
              </Touchable>
            );
          })}
        </View>

        {backups && backups.length > 0 ? (
          <AppText variant="caption" tone="muted" style={{ paddingHorizontal: spacing.xs }}>
            {t('backups.footer', { keep: BACKUP_KEEP_DAYS, auto: AUTO_BACKUP_DAYS })}
          </AppText>
        ) : null}
      </ScrollView>

      {selected ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: c.surface,
            borderTopWidth: 1,
            borderTopColor: c.border,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: insets.bottom + spacing.md,
            gap: spacing.sm,
          }}
        >
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {t('backups.selected', { when: backupWhen(selected.createdAt, translator) })}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Touchable
              onPress={() => doDelete(selected)}
              disabled={busy !== null}
              accessibilityRole="button"
              accessibilityLabel={t('backups.delete')}
              style={({ pressed }) => ({
                width: 48,
                height: 48,
                borderRadius: 24,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? c.border : c.track,
                opacity: busy !== null && busy !== 'delete' ? 0.45 : 1,
              })}
            >
              {busy === 'delete' ? <ActivityIndicator size="small" color={c.textMuted} /> : <Icon name="trash-outline" size={20} color={c.text} />}
            </Touchable>
            <Button
              label={t('backups.saveJson')}
              kind="soft"
              loading={busy === 'export'}
              disabled={busy !== null}
              style={{ flex: 1, paddingHorizontal: spacing.sm }}
              onPress={() => void doExport(selected)}
            />
            <Button
              label={t('backups.restore')}
              disabled={busy !== null}
              style={{ flex: 1, paddingHorizontal: spacing.sm }}
              onPress={() => router.push({ pathname: '/backup/restore', params: { id: selected.id } })}
            />
          </View>
        </View>
      ) : null}

      <BackupConfirmSheet ready={confirm} onClose={() => setConfirm(null)} onConfirm={doBackup} />

      <BottomSheet visible={fileSheet} onClose={() => setFileSheet(false)}>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="title" accessibilityRole="header" style={{ marginBottom: spacing.xs }}>
            {t('backups.useFile')}
          </AppText>
          <SheetRow icon="download-outline" label={t('backups.file.restore')} detail={t('backups.file.restore.detail')} onPress={restoreFromFile} />
          <SheetRow icon="document-outline" label={t('backups.file.export')} detail={t('backups.file.export.detail')} onPress={exportNow} />
        </View>
      </BottomSheet>
    </View>
  );
}

function SheetRow({ icon, label, detail, onPress }: { icon: IconName; label: string; detail: string; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Touchable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={detail}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 56,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: pressed ? theme.colors.track : 'transparent',
      })}
    >
      <Icon name={icon} size={22} color={theme.colors.text} />
      <View style={{ flex: 1 }}>
        <AppText variant="body">{label}</AppText>
        <AppText variant="caption" tone="muted">
          {detail}
        </AppText>
      </View>
    </Touchable>
  );
}

/** The question before a backup (§11): what will be saved, and that it lives in the same Database as the data. */
function BackupConfirmSheet({
  ready,
  onClose,
  onConfirm,
}: {
  ready: { backup: BackupFile; counts: BackupCounts } | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useT();
  const { theme } = useTheme();
  const c = theme.colors;
  const amber = theme.tints.amber;
  const n = ready?.counts;
  const items = n
    ? [
        { label: t('backups.confirm.transactions'), value: String(n.transactions) },
        { label: t('backups.confirm.categories'), value: String(n.categories) },
        { label: t('backups.confirm.wallets'), value: t('backups.confirm.pair', { a: n.wallets, b: n.moves }) },
        { label: t('backups.confirm.shares'), value: t('backups.confirm.pair', { a: n.shares, b: n.payments }) },
        { label: t('backups.confirm.bills'), value: String(n.bills) },
        { label: t('backups.confirm.prefs'), value: t('backups.confirm.prefs.value') },
      ]
    : [];
  return (
    <BottomSheet visible={ready !== null} onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <AppText variant="title" accessibilityRole="header">{t('backups.confirm.title')}</AppText>
        <AppText tone="muted">{t('backups.confirm.body')}</AppText>
        <View style={{ gap: spacing.sm }}>
          {items.map((it) => (
            <View key={it.label} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name="checkmark" size={18} color={c.success} />
              <AppText style={{ flex: 1 }}>{it.label}</AppText>
              <AppText tone="muted" style={{ flexShrink: 1, textAlign: 'right' }}>
                {it.value}
              </AppText>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: amber.fill }}>
          <Icon name="warning-outline" size={20} color={amber.ink} />
          <AppText variant="caption" style={{ flex: 1, color: amber.ink }}>
            {t('backups.confirm.warning')}
          </AppText>
        </View>
        <Button label={t('backups.confirm.go')} icon="cloud-upload-outline" onPress={onConfirm} />
        <Button label={t('common.cancel')} kind="ghost" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}
