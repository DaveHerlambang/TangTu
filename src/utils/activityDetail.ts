/**
 * What a bell message's detail sheet shows (0.8.1, owner's option B): number tiles like Home's summary card, category
 * bars like Charts, the biggest purchase, chips for "higher / lower than usual", a progress bar for "tanggal tua".
 * Every figure has its own label instead of one long line. Pure (runs under the Node tests); the sheet only draws it.
 */
import type { Activity, CategorySnapshot } from '@/db/activityRepository';
import type { Translator } from '@/i18n/core';
import { formatDayMonthYear } from '@/i18n/dates';
import { categoryName } from '@/utils/categoryNames';
import { formatPeriodRange, formatPeriodShort, periodLastDay, periodStart, periodWord } from '@/utils/format';
import { formatMoney } from '@/utils/money';

export type DetailTone = 'default' | 'accent' | 'success' | 'muted';

export interface DetailTile {
  key: string;
  label: string;
  value: string;
  /** A second line under the value ("Dec 2025"). */
  sub?: string;
  tone: DetailTone;
}

export interface DetailBar {
  category: CategorySnapshot;
  name: string;
  amount: string;
  /** Share of the period's spending, 0–100. */
  percent: number;
  /** Bar length against the largest one, 0–100. */
  width: number;
}

export interface ActivityDetail {
  tiles: DetailTile[];
  bars?: { title: string; items: DetailBar[] };
  biggest?: { label: string; category: CategorySnapshot; amount: string; what: string };
  chips?: { label: string; direction: 'up' | 'down'; names: string[] }[];
  progress?: { label: string; range: string; fraction: number };
  facts?: { label: string; value: string; highlight?: boolean }[];
  /** A plain sentence when there are no figures (an undone restore). */
  text?: string;
  footer?: string;
}

const DAY_MS = 86_400_000;

export function activityDetail(a: Activity, translator: Translator): ActivityDetail | null {
  const { t, tp, lang } = translator;
  const bars = (top: (CategorySnapshot & { spent: number })[], total: number, money: (n: number) => string) =>
    top.length === 0
      ? undefined
      : {
          title: t('activity.detail.top'),
          items: top.slice(0, 3).map((c) => ({
            category: c,
            name: categoryName(c, lang),
            amount: money(c.spent),
            percent: total > 0 ? Math.round((c.spent / total) * 100) : 0,
            width: top[0].spent > 0 ? Math.max(4, Math.round((c.spent / top[0].spent) * 100)) : 0,
          })),
        };
  const biggest = (b: { amount: number; note: string; category: CategorySnapshot } | null | undefined, money: (n: number) => string) =>
    b
      ? { label: t('activity.detail.biggest'), category: b.category, amount: money(b.amount), what: b.note.trim() || categoryName(b.category, lang) }
      : undefined;

  switch (a.kind) {
    case 'recap': {
      const p = a.params;
      const money = (n: number) => formatMoney(n, p.currency);
      const tiles: DetailTile[] = [{ key: 'spent', label: t('home.summary.spent'), value: money(p.spent), tone: 'accent' }];
      if (p.income > 0) {
        tiles.push({ key: 'income', label: t('home.summary.income'), value: money(p.income), tone: 'success' });
        // As on Home (§4, §5): past the income, calm words and a muted figure, never a minus or red.
        tiles.push(
          p.left >= 0
            ? { key: 'left', label: t('activity.detail.left'), value: money(p.left), tone: 'default' }
            : { key: 'over', label: t('activity.detail.over'), value: money(-p.left), tone: 'muted' },
        );
      }
      tiles.push({ key: 'count', label: t('home.stat.count'), value: String(p.count), tone: 'default' });
      const names = (dir: 'up' | 'down') => (p.compare ?? []).filter((c) => c.direction === dir).map((c) => categoryName(c, lang));
      const chips = (['up', 'down'] as const)
        .map((dir) => ({ label: t(dir === 'up' ? 'activity.detail.higher' : 'activity.detail.lower'), direction: dir, names: names(dir) }))
        .filter((c) => c.names.length > 0);
      return {
        tiles,
        bars: bars(p.top, p.spent, money),
        biggest: biggest(p.biggest, money),
        chips: chips.length > 0 ? chips : undefined,
        footer: t(periodWord(p.startDay) === 'month' ? 'activity.detail.month' : 'activity.detail.period', {
          range: formatPeriodRange(p.period, p.startDay, lang),
        }),
      };
    }
    case 'tanggal_tua': {
      const p = a.params;
      const money = (n: number) => formatMoney(n, p.currency);
      const total = Math.round((periodLastDay(p.period, p.startDay).getTime() - periodStart(p.period, p.startDay).getTime()) / DAY_MS) + 1;
      const last = p.daysLeft <= 1;
      const tiles: DetailTile[] = [{ key: 'left', label: t('activity.detail.left'), value: money(p.left), tone: 'accent' }];
      // On the last day "about X a day" would just repeat what's left (0.8.1, owner).
      if (!last) tiles.push({ key: 'perDay', label: t('activity.detail.perDay'), value: money(p.perDay), tone: 'default' });
      return {
        tiles,
        progress: {
          label: last ? t('activity.detail.lastDay') : t('activity.detail.daysLeft', { days: tp('count.days', p.daysLeft) }),
          range: formatPeriodRange(p.period, p.startDay, lang),
          fraction: total > 0 ? Math.min(1, Math.max(0, (total - p.daysLeft + 1) / total)) : 1,
        },
      };
    }
    case 'year_recap': {
      const p = a.params;
      const money = (n: number) => formatMoney(n, p.currency);
      const tiles: DetailTile[] = [{ key: 'spent', label: t('home.summary.spent'), value: money(p.spent), tone: 'accent' }];
      if (p.income > 0) tiles.push({ key: 'income', label: t('home.summary.income'), value: money(p.income), tone: 'success' });
      if (p.highest)
        tiles.push({
          key: 'highest',
          label: t('activity.detail.highest'),
          value: money(p.highest.spent),
          sub: formatPeriodShort(p.highest.period, lang),
          tone: 'default',
        });
      if (p.lowest)
        tiles.push({
          key: 'lowest',
          label: t('activity.detail.lowest'),
          value: money(p.lowest.spent),
          sub: formatPeriodShort(p.lowest.period, lang),
          tone: 'default',
        });
      return { tiles, bars: bars(p.top, p.spent, money), biggest: biggest(p.biggest, money), footer: tp('count.transactions', p.count) };
    }
    case 'restore': {
      const p = a.params;
      return {
        tiles: [
          { key: 'categories', label: t('activity.detail.categories'), value: String(p.categories), tone: 'default' },
          { key: 'transactions', label: t('home.stat.count'), value: String(p.transactions), tone: 'default' },
        ],
        facts: [
          { label: t('activity.detail.backupFrom'), value: formatDayMonthYear(new Date(p.exportedAt), lang) },
          ...(p.undoUntil
            ? [{ label: t('activity.detail.undoUntil'), value: formatDayMonthYear(new Date(p.undoUntil), lang), highlight: true }]
            : []),
        ],
      };
    }
    case 'restore_undone':
      return { tiles: [], text: t('activity.restoreUndone.body') };
    case 'whats_new':
    case 'share_due':
    case 'card_recorded':
      return null; // opens its own page (the release notes, the subscription, the card)
  }
}
