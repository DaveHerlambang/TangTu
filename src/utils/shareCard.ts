/**
 * The bill as a picture (0.12.0, docs/SPEC.md §4): what the card for the whole group and the card for one member
 * show, worked out from the same dues as the screens (`memberDues`). Pure (no React Native imports), so the tests
 * run it under Node. The card's look is fixed (white body, a band in the service's colour) because it is a picture
 * sent to other people, not a screen in the app's theme.
 */
import { brandLogo } from '@/brands/logos';
import { TINT_ORDER, themes } from '@/theme/themes';
import type { ShareMember, ShareWithMembers } from '@/types/models';
import { contrast, lastBilledMonth, logoTile, memberDues, monthKeyOf, nameHash, shareLogo } from '@/utils/shares';

/** The card's body and text colours (the Light theme's), whatever theme the app is in. */
export const CARD_COLORS = {
  body: '#FFFFFF',
  text: themes.light.colors.text,
  muted: themes.light.colors.textMuted,
  line: themes.light.colors.border,
  track: themes.light.colors.track,
  paid: themes.light.colors.success,
  onBand: '#FFFFFF',
  /** The paid mark in the member card's months. */
  paidFill: themes.light.tints.mint.fill,
  paidInk: themes.light.tints.mint.ink,
  /** The outline of a month not paid yet: an outline, never red (§5, nothing shames). */
  openRing: themes.light.colors.outline,
} as const;

/** White text on the band must read (4.5:1, like body text). */
export const BAND_MIN_CONTRAST = 4.5;
/** The tile a logo sits on in the band: near-black, or white for a logo too dark for it. */
export const BAND_TILE_DARK = '#141414';

const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

/** A colour made darker by `factor` (0–1), keeping its hue: "#E50914" × 0.8. */
export function darken(color: string, factor: number): string {
  const n = parseInt(color.replace('#', ''), 16);
  return `#${hex(((n >> 16) & 255) * factor)}${hex(((n >> 8) & 255) * factor)}${hex((n & 255) * factor)}`.toUpperCase();
}

/**
 * The band's colour: the service's own colour, darkened just enough for white text to read on it. Without a logo,
 * the ink of the tint the name picks (the same tint as its monogram), which already reads on white.
 */
export function bandColor(logo: string | null, name: string): string {
  const brand = brandLogo(shareLogo(logo));
  if (!brand) return themes.light.tints[TINT_ORDER[nameHash(name, TINT_ORDER.length)]].ink.toUpperCase();
  let color = brand.hex.toUpperCase();
  for (let i = 0; i < 40 && contrast(color, CARD_COLORS.onBand) < BAND_MIN_CONTRAST; i++) color = darken(color, 0.92);
  return color;
}

/** The tile behind the logo in the band (the logo keeps its own colour, §7.5). */
export const bandTile = (logoHex: string): string => logoTile(logoHex, BAND_TILE_DARK);

export type GroupRowState = 'owes' | 'paid' | 'upcoming';

export interface GroupCardRow {
  id: string;
  name: string;
  state: GroupRowState;
  /** Months owed, oldest first (state "owes"). */
  owed: string[];
  owedAmount: number;
  /** The last month paid for (state "paid"). */
  paidThrough: string | null;
  /** The first month to be billed (state "upcoming": nothing billed yet). */
  firstMonth: string;
}

export interface GroupCard {
  /** The month of the latest bill (the pill on the card). */
  month: string;
  /** Everything still owed, all members. */
  owed: number;
  rows: GroupCardRow[];
  /** What each member pays a month, when they all pay the same; null otherwise. */
  sameRate: number | null;
}

/** The latest month billed (or the month the share ended in, if it ended). */
const cardMonth = (share: Pick<ShareWithMembers, 'billing_day' | 'ended_at'>, now: Date): string => {
  const ended = share.ended_at ? new Date(share.ended_at) : null;
  const at = ended && ended.getTime() < now.getTime() ? ended : now;
  return lastBilledMonth(at, share.billing_day);
};

/**
 * The card for the whole group: every member still in, and anyone who left but still owes, in the app's order.
 * Calm words only: what is owed and for which months, or "Paid".
 */
export function groupCard(share: ShareWithMembers, now: Date = new Date()): GroupCard {
  const rows: GroupCardRow[] = [];
  const rates = new Set<number>();
  let owed = 0;
  for (const m of share.members) {
    const d = memberDues(share, m, now);
    if (d.left && d.owed.length === 0) continue;
    owed += d.owedAmount;
    if (d.nextBill !== null) rates.add(d.rate);
    rows.push({
      id: m.id,
      name: m.name,
      state: d.owed.length > 0 ? 'owes' : d.paidThrough !== null || d.due.length > 0 ? 'paid' : 'upcoming',
      owed: d.owed,
      owedAmount: d.owedAmount,
      paidThrough: d.paidThrough,
      firstMonth: m.start_month,
    });
  }
  return { month: cardMonth(share, now), owed, rows, sameRate: rates.size === 1 ? [...rates][0] : null };
}

/** How many months the member card shows (the latest bills). */
export const CARD_RECENT_MONTHS = 5;

export interface MemberCard {
  owed: string[];
  owedAmount: number;
  paidThrough: string | null;
  /** Their next bill, or null when they left or the share ended. */
  nextBill: Date | null;
  /** What they pay a month now. */
  rate: number;
  /** The latest billed months (up to five), oldest first, each paid or not. */
  recent: { month: string; paid: boolean }[];
}

/** The card for one member: what they owe, for which months, their latest months at a glance and the next bill. */
export function memberCard(share: ShareWithMembers, member: ShareMember, now: Date = new Date()): MemberCard {
  const d = memberDues(share, member, now);
  const paidCount = d.due.length - d.owed.length;
  const recent = d.due.map((month, i) => ({ month, paid: i < paidCount })).slice(-CARD_RECENT_MONTHS);
  return { owed: d.owed, owedAmount: d.owedAmount, paidThrough: d.paidThrough, nextBill: d.nextBill, rate: d.rate, recent };
}

/** The picture's file name: "tangtu-netflix-premium-2026-12.png" or "…-budi-2026-12.png". Letters and digits only. */
export function cardFileName(shareName: string, memberName: string | null, now: Date = new Date()): string {
  const slug = (s: string) =>
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  return ['tangtu', slug(shareName), memberName ? slug(memberName) : '', monthKeyOf(now)].filter(Boolean).join('-') + '.png';
}
