import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { CategoryBadge } from '@/components/CategoryBadge';
import { Icon } from '@/components/Icon';
import { FALLBACK_ICON, templateOf, type CategoryIcon } from '@/constants/categories';
import type { CategorySnapshot } from '@/db/activityRepository';
import { listArchivedCategories, listCategories } from '@/db/categoriesRepository';
import type { Db } from '@/db/db';
import { useDbQuery } from '@/hooks/useDbQuery';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing, type TintKey } from '@/theme/themes';
import type { Category, Id } from '@/types/models';
import type { ActivityDetail, DetailTile } from '@/utils/activityDetail';
import { fitFontSize } from '@/utils/fitText';

/** Every expense category, archived too, so a recap's categories show their own badge. */
const loadCategories = async (db: Db): Promise<Map<Id, Category>> => {
  const [active, archived] = await Promise.all([listCategories(db, 'EXPENSE'), listArchivedCategories(db, 'EXPENSE')]);
  return new Map([...active, ...archived].map((c) => [c.id, c]));
};

/**
 * A bell message's detail (0.8.1, owner's option B): tiles like Home's summary card, bars like Charts, the biggest
 * purchase, "higher / lower than usual" chips, the days left of a period. Built from `activityDetail`.
 */
export function ActivityDetailView({ detail }: { detail: ActivityDetail }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { t } = useT();
  // A module-level function, so the query is stable without useCallback.
  const { data: categories } = useDbQuery(loadCategories);
  // The badge from the category as it is now; a template's look, or a neutral one, if it's gone.
  const badge = (s: CategorySnapshot): { icon: CategoryIcon; tint: TintKey } => {
    const live = categories?.get(s.id);
    if (live) return { icon: live.icon, tint: live.tint };
    if (s.template_key) {
      const tpl = templateOf(s.template_key);
      return { icon: tpl.icon, tint: tpl.tint };
    }
    return { icon: FALLBACK_ICON, tint: 'slate' };
  };
  const box = { backgroundColor: c.background, borderWidth: 1, borderColor: c.border, borderRadius: radius.md } as const;
  const pairs: DetailTile[][] = [];
  for (let i = 0; i < detail.tiles.length; i += 2) pairs.push(detail.tiles.slice(i, i + 2));

  return (
    <View style={{ gap: spacing.md }}>
      {detail.text ? <AppText>{detail.text}</AppText> : null}

      {pairs.map((pair) => (
        <View key={pair[0].key} style={{ flexDirection: 'row', gap: spacing.sm }}>
          {pair.map((tile) => (
            <View
              key={tile.key}
              accessible
              accessibilityLabel={`${tile.label}: ${tile.value}${tile.sub ? `, ${tile.sub}` : ''}`}
              style={[box, { flex: 1, padding: spacing.md, gap: 2 }]}
            >
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {tile.label}
              </AppText>
              <FitValue text={tile.value} tone={tile.tone} />
              {tile.sub ? (
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {tile.sub}
                </AppText>
              ) : null}
            </View>
          ))}
        </View>
      ))}

      {detail.progress ? (
        <View
          accessible
          accessibilityLabel={`${detail.progress.label}. ${detail.progress.range}`}
          style={[box, { padding: spacing.md, gap: spacing.sm }]}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
            <AppText variant="label">{detail.progress.label}</AppText>
            <AppText variant="caption" tone="muted">
              {detail.progress.range}
            </AppText>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.track, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(detail.progress.fraction * 100)}%`, height: '100%', borderRadius: 4, backgroundColor: c.primary }} />
          </View>
        </View>
      ) : null}

      {detail.bars ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" tone="muted">
            {detail.bars.title}
          </AppText>
          {detail.bars.items.map((bar) => (
            <View
              key={bar.category.id}
              accessible
              accessibilityLabel={`${bar.name}: ${bar.amount}, ${t('activity.detail.share', { percent: bar.percent })}`}
              style={{ gap: 6 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <CategoryBadge {...badge(bar.category)} size={26} />
                <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
                  {bar.name}
                </AppText>
                <AppText variant="label" style={{ fontVariant: ['tabular-nums'] }}>
                  {bar.amount}
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.track, overflow: 'hidden' }}>
                  <View style={{ width: `${bar.width}%`, height: '100%', borderRadius: 4, backgroundColor: c.accent }} />
                </View>
                <AppText variant="caption" tone="muted" style={{ width: 38, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
                  {`${bar.percent}%`}
                </AppText>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {detail.biggest ? (
        <View
          accessible
          accessibilityLabel={`${detail.biggest.label}: ${detail.biggest.amount}, ${detail.biggest.what}`}
          style={[box, { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }]}
        >
          <CategoryBadge {...badge(detail.biggest.category)} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="caption" tone="muted">
              {detail.biggest.label}
            </AppText>
            <AppText variant="heading" numberOfLines={2}>
              {detail.biggest.amount}
              <AppText variant="heading" tone="muted">{` · ${detail.biggest.what}`}</AppText>
            </AppText>
          </View>
        </View>
      ) : null}

      {detail.chips?.map((group) => (
        <View key={group.direction} accessible accessibilityLabel={`${group.label}: ${group.names.join(', ')}`} style={{ gap: spacing.xs }}>
          <AppText variant="caption" tone="muted">
            {group.label}
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {group.names.map((n) => (
              <View
                key={n}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingVertical: 5,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radius.pill,
                  backgroundColor: c.track,
                }}
              >
                <Icon name={group.direction === 'up' ? 'trending-up' : 'trending-down'} size={13} color={c.primaryText} />
                <AppText variant="caption">{n}</AppText>
              </View>
            ))}
          </View>
        </View>
      ))}

      {detail.facts ? (
        <View style={box}>
          {detail.facts.map((f, i) => (
            <View
              key={f.label}
              accessible
              accessibilityLabel={`${f.label} ${f.value}`}
              style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border }}
            >
              <AppText variant="label" style={{ flex: 1 }}>
                {f.label}
              </AppText>
              <AppText variant="label" style={f.highlight ? { color: c.primaryText } : null}>
                {f.value}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {detail.footer ? (
        <AppText variant="caption" tone="muted">
          {detail.footer}
        </AppText>
      ) : null}
    </View>
  );
}

/** A tile's figure: one line, its font stepping down to fit the tile instead of ending in "…". */
function FitValue({ text, tone }: { text: string; tone: DetailTile['tone'] }) {
  const [width, setWidth] = useState(0);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <AppText variant="title" tone={tone} numberOfLines={1} style={{ fontSize: fitFontSize(text, width, 19), fontVariant: ['tabular-nums'] }}>
        {text}
      </AppText>
    </View>
  );
}
