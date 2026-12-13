import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { LoadError } from '@/components/LoadError';
import { CARD_WIDTH, GroupBillCard, MemberBillCard } from '@/components/ShareBillCard';
import type { Db } from '@/db/db';
import { getShare } from '@/db/sharesRepository';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { captureCard, shareCard, type CardImage } from '@/platform/shareImage';
import { showAlert } from '@/store/useDialogStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/themes';
import { errorAlert } from '@/utils/errorMessage';
import { cardFileName } from '@/utils/shareCard';

/** How long the card is left on screen before it is captured: the logo and the fonts are drawn by then. */
const SETTLE_MS = 350;

/**
 * Send the bill as a picture (0.12.0, §4): the card for the whole group, or for one member when `member` is given.
 * The screen shows the card as it will be sent; the picture is made as soon as it is on screen, so "Share picture"
 * opens the share sheet at once (Safari only allows that straight after a tap). WhatsApp, or anything else, is
 * picked there: TangTu sends nothing itself.
 */
export default function ShareCardScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const c = theme.colors;
  const translator = useT();
  const { t } = translator;
  const { width: windowWidth } = useWindowDimensions();
  const { id, member: memberId } = useLocalSearchParams<{ id: string; member?: string }>();
  const load = useCallback((db: Db) => getShare(db, id), [id]);
  const { data: share, error, reload } = useDbQuery(load);
  const member = share && memberId ? (share.members.find((m) => m.id === memberId) ?? null) : null;
  const now = useMemo(() => (share ? new Date() : new Date()), [share]);
  const width = Math.min(CARD_WIDTH, Math.floor(windowWidth - spacing.lg * 2));
  const viewRef = useRef<HostInstance>(null);
  const [laidOut, setLaidOut] = useState(false);
  const [sharing, setSharing] = useState(false);
  const fileName = share ? cardFileName(share.name, member?.name ?? null, now) : '';
  const missing = !!share && !!memberId && !member;
  // What the picture is of: a new one whenever the card's data or width changes. A picture made of an older card
  // is ignored rather than cleared, so nothing is set while rendering or straight inside the effect.
  const of = useMemo(() => ({ share, member, width }), [share, member, width]);
  const [made, setMade] = useState<{ of: typeof of; image: CardImage | null } | null>(null);
  const image = made?.of === of ? made.image : null;
  const failed = made?.of === of && made.image === null;

  useEffect(() => {
    if (!of.share || missing || !laidOut) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      captureCard(viewRef, fileName).then(
        (picture) => {
          if (!cancelled) setMade({ of, image: picture });
        },
        () => {
          if (!cancelled) setMade({ of, image: null });
        },
      );
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [of, missing, laidOut, fileName]);

  const fail = (e: unknown) => {
    const { title, message } = errorAlert(e, translator);
    showAlert(title, message);
  };

  const send = async () => {
    setSharing(true);
    try {
      // The first try failed (rare): make it again now. On the web the share sheet may then refuse; it downloads.
      const picture = image ?? (await captureCard(viewRef, fileName));
      if (!image) setMade({ of, image: picture });
      await shareCard(picture, t('screen.shareCard'));
    } catch (e) {
      fail(e);
    } finally {
      setSharing(false);
    }
  };

  if (error && !share) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <LoadError onRetry={() => void reload()} />
      </View>
    );
  }
  if ((share === null && !error) || missing) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, padding: spacing.lg }}>
        <Stack.Screen options={{ title: t('screen.shareCard') }} />
        <Card>
          <AppText tone="muted">{t('error.share.notFound')}</AppText>
        </Card>
      </View>
    );
  }
  if (!share) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  return (
    <>
      <Stack.Screen options={{ title: t('screen.shareCard') }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.background }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, alignItems: 'center', paddingBottom: insets.bottom + spacing.xl }}
      >
        <AppText tone="muted" style={{ width, textAlign: 'center' }}>
          {member ? t('shareCard.hint.member', { name: member.name }) : t('shareCard.hint.group')}
        </AppText>
        <View
          onLayout={() => setLaidOut(true)}
          style={{ width, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.border, boxShadow: theme.shadow }}
          accessibilityRole="image"
          accessibilityLabel={member ? t('shareCard.sendMember', { name: member.name }) : t('shareCard.sendGroup')}
        >
          {member ? (
            <MemberBillCard share={share} member={member} now={now} width={width - 2} viewRef={viewRef} />
          ) : (
            <GroupBillCard share={share} now={now} width={width - 2} viewRef={viewRef} />
          )}
        </View>
        <Button
          label={image || failed ? t('shareCard.share') : t('shareCard.preparing')}
          icon="share-outline"
          loading={sharing}
          disabled={(!image && !failed) || sharing}
          onPress={() => void send()}
          style={{ width }}
        />
      </ScrollView>
    </>
  );
}
