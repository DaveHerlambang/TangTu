/**
 * Shared subscriptions — Patungan (0.11.0, docs/SPEC.md §4): who owes what. Pure functions (no React Native
 * imports) so the tests run them under Node. Nothing here is stored: a member's dues are worked out from their
 * start month, the billing day, their amount history and how many months their payments settled.
 *
 * Months are keys "YYYY-MM". The bill of month K falls on the billing day of K, in local time; days 29–31 clamp
 * to the month's last day (day 31 in February = 28/29 Feb), like period start days (§3). A member owes every
 * month from their start month through their end month (if any) whose bill date has come, and — once the share
 * ended — whose bill date was on or before the end. Payments settle months oldest first.
 */
import { BRAND_LOGOS, brandLogo } from '@/brands/logos';
import type { Language } from '@/i18n/core';
import { MONTHS_SHORT } from '@/i18n/dates';
import type { Share, ShareAmount, ShareMember } from '@/types/models';

export const SHARE_NAME_MAX = 60;
export const MEMBER_NAME_MAX = 40;
export const SHARE_SLOTS_MAX = 50;

const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const isMonthKey = (key: string): boolean => MONTH_KEY.test(key);

const parse = (key: string): [number, number] => {
  const [y, m] = key.split('-').map(Number);
  return [y, m - 1];
};

const keyOf = (year: number, monthIndex: number): string => {
  const d = new Date(year, monthIndex, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** The month key of a local date: 12 Dec 2026 → "2026-12". */
export const monthKeyOf = (d: Date): string => keyOf(d.getFullYear(), d.getMonth());

/** Moves a month key by whole months. */
export const shiftMonth = (key: string, delta: number): string => {
  const [y, m] = parse(key);
  return keyOf(y, m + delta);
};

/** Whole months from `a` to `b` ("2026-10" → "2026-12" = 2; negative when b is earlier). */
export const monthsBetween = (a: string, b: string): number => {
  const [ya, ma] = parse(a);
  const [yb, mb] = parse(b);
  return (yb - ya) * 12 + (mb - ma);
};

const daysInMonth = (year: number, monthIndex: number) => new Date(year, monthIndex + 1, 0).getDate();

/** 00:00 local on the day month `key` is billed. */
export const billDate = (key: string, billingDay: number): Date => {
  const [y, m] = parse(key);
  return new Date(y, m, Math.min(billingDay, daysInMonth(y, m)));
};

/** The latest month whose bill date is on or before `date` (the day counts: billed that morning). */
export const lastBilledMonth = (date: Date, billingDay: number): string => {
  const key = monthKeyOf(date);
  return billDate(key, billingDay).getTime() <= new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
    ? key
    : shiftMonth(key, -1);
};

/** Until when months are billed: now, or the day the share ended if earlier. */
const billedThrough = (share: Pick<Share, 'billing_day' | 'ended_at'>, now: Date): string => {
  const ended = share.ended_at ? new Date(share.ended_at) : null;
  return lastBilledMonth(ended && ended.getTime() < now.getTime() ? ended : now, share.billing_day);
};

/** The amount a member pays for month `key`: the latest change on or before it (the first one before that). */
export const rateAt = (amounts: readonly ShareAmount[], key: string): number => {
  if (amounts.length === 0) return 0;
  let rate = amounts[0].amount;
  for (const a of amounts) if (a.from_month <= key) rate = a.amount;
  return rate;
};

/** Sorted oldest first, one row per month (the last one given wins). */
export const sortAmounts = (amounts: readonly ShareAmount[]): ShareAmount[] => {
  const byMonth = new Map<string, number>();
  for (const a of amounts) byMonth.set(a.from_month, a.amount);
  return [...byMonth].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([from_month, amount]) => ({ from_month, amount }));
};

/**
 * The history after the member's amount becomes `amount` from `fromMonth` on: changes planned from then on
 * are replaced, months before keep their amount. No row is added when nothing changes.
 */
export const withAmount = (amounts: readonly ShareAmount[], fromMonth: string, amount: number): ShareAmount[] => {
  const kept = sortAmounts(amounts).filter((a) => a.from_month < fromMonth);
  if (kept.length > 0 && rateAt(kept, fromMonth) === amount) return kept;
  return [...kept, { from_month: fromMonth, amount }];
};

export interface MemberDues {
  /** Months billed so far (start month through the last bill, within the end month). */
  due: string[];
  /** Months billed and not paid yet, oldest first. */
  owed: string[];
  owedAmount: number;
  /** The first unpaid bill's date: "unpaid since". */
  unpaidSince: Date | null;
  /** The last month their payments cover (may be ahead of the bills); null before the first payment. */
  paidThrough: string | null;
  /** Their next bill (null when they left or the share ended). */
  nextBill: Date | null;
  /** What they pay a month now (their next bill's amount, or the last one's when there's none). */
  rate: number;
  /** Their end month has been billed: they left. */
  left: boolean;
}

export function memberDues(
  share: Pick<Share, 'billing_day' | 'ended_at'>,
  member: Pick<ShareMember, 'start_month' | 'end_month' | 'amounts' | 'paid_months'>,
  now: Date = new Date(),
): MemberDues {
  const through = billedThrough(share, now);
  const last = member.end_month !== null && member.end_month < through ? member.end_month : through;
  const count = Math.max(0, monthsBetween(member.start_month, last) + 1);
  const due = Array.from({ length: count }, (_, i) => shiftMonth(member.start_month, i));
  const paid = Math.max(0, member.paid_months);
  const owed = due.slice(paid);
  const owedAmount = owed.reduce((sum, k) => sum + rateAt(member.amounts, k), 0);
  const next = count > 0 ? shiftMonth(due[count - 1], 1) : member.start_month;
  const open = share.ended_at === null && (member.end_month === null || next <= member.end_month);
  return {
    due,
    owed,
    owedAmount,
    unpaidSince: owed.length > 0 ? billDate(owed[0], share.billing_day) : null,
    paidThrough: paid > 0 ? shiftMonth(member.start_month, paid - 1) : null,
    nextBill: open ? billDate(next, share.billing_day) : null,
    rate: rateAt(member.amounts, open ? next : (due[count - 1] ?? member.start_month)),
    left: !open && share.ended_at === null,
  };
}

/** What paying `months` of the owed months settles (oldest first): those months and their total. */
export function settle(dues: Pick<MemberDues, 'owed'>, amounts: readonly ShareAmount[], months: number): { months: string[]; amount: number } {
  const n = Math.max(0, Math.min(Math.floor(months), dues.owed.length));
  const settled = dues.owed.slice(0, n);
  return { months: settled, amount: settled.reduce((sum, k) => sum + rateAt(amounts, k), 0) };
}

/**
 * The month a new amount starts from when it's edited today: the member's next bill. Months already billed
 * keep what they cost then.
 */
export const nextAmountMonth = (share: Pick<Share, 'billing_day' | 'ended_at'>, member: Pick<ShareMember, 'start_month'>, now: Date = new Date()): string => {
  const next = shiftMonth(billedThrough(share, now), 1);
  return next > member.start_month ? next : member.start_month;
};

/**
 * The end month for a member taken off a share who already paid something (their payments must keep pointing
 * at them): their last bill so far, or the last month they paid ahead for. Null: nothing billed or paid, so
 * they can simply be removed.
 */
export function leavingMonth(dues: Pick<MemberDues, 'due' | 'paidThrough'>): string | null {
  const lastDue = dues.due.length > 0 ? dues.due[dues.due.length - 1] : null;
  if (lastDue === null) return dues.paidThrough;
  if (dues.paidThrough === null) return lastDue;
  return dues.paidThrough > lastDue ? dues.paidThrough : lastDue;
}

/** Price ÷ slots, rounded down: the suggested amount for one slot. The remainder stays with the owner. */
export const suggestAmount = (price: number, slots: number): number =>
  Number.isSafeInteger(price) && price > 0 && Number.isInteger(slots) && slots > 0 ? Math.floor(price / slots) : 0;

export interface ShareTotals {
  /** What everyone still owes, all months together. */
  owed: number;
  /** How many members owe something. */
  owing: number;
  /** What the current members pay a month together. */
  members: number;
  /** price − members: what's left for the owner (negative when members pay more than the price). */
  mine: number;
}

export function shareTotals(share: Pick<Share, 'billing_day' | 'ended_at' | 'price'> & { members: readonly ShareMember[] }, now: Date = new Date()): ShareTotals {
  let owed = 0;
  let owing = 0;
  let members = 0;
  for (const m of share.members) {
    const d = memberDues(share, m, now);
    owed += d.owedAmount;
    if (d.owed.length > 0) owing += 1;
    if (d.nextBill !== null) members += d.rate;
  }
  return { owed, owing, members, mine: share.price - members };
}

// ---------------------------------------------------------------------------
// Words

/** "Dec 2026", "Oct – Dec 2026", "Nov 2026 – Jan 2027": the months a payment covers (the note, the sheet). */
export function formatMonthSpan(months: readonly string[], lang: Language): string {
  if (months.length === 0) return '';
  const label = (key: string, withYear: boolean) => {
    const [y, m] = parse(key);
    return withYear ? `${MONTHS_SHORT[lang][m]} ${y}` : MONTHS_SHORT[lang][m];
  };
  const first = months[0];
  const last = months[months.length - 1];
  if (first === last) return label(first, true);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${label(first, !sameYear)} – ${label(last, true)}`;
}

/** The payment's note: "Spotify Premium Family · Budi · Oct – Dec 2026". */
export const paymentNote = (shareName: string, memberName: string, months: readonly string[], lang: Language): string =>
  [shareName.trim(), memberName.trim(), formatMonthSpan(months, lang)].filter(Boolean).join(' · ');

/** Trims and collapses spaces (names are shown on one line). */
export const cleanName = (name: string, max: number): string => name.trim().replace(/\s+/g, ' ').slice(0, max);

// ---------------------------------------------------------------------------
// Logos (§7.5)

/**
 * What in a name means a service (0.11.1 grew the list from 5 to 41). `any`: the phrase may be anywhere in the name,
 * as whole words ("spotify premium family"); `first`: only as the name's first words, for the services whose name is
 * also a plain word ("Medium plan", "Max", "X"): a name that merely contains it is not that service. A service not
 * listed here is found by its title and its key. The longest phrase wins, so "YouTube Music" beats "YouTube".
 */
const BRAND_WORDS: Record<string, { any?: readonly string[]; first?: readonly string[] }> = {
  spotify: { any: ['spotify'] },
  youtube: { any: ['youtube', 'yt'] },
  youtubemusic: { any: ['youtube music', 'yt music', 'ytm'] },
  netflix: { any: ['netflix'] },
  claude: { any: ['claude'] },
  gemini: { any: ['gemini'] },
  hbomax: { any: ['hbo max', 'hbo'] },
  max: { first: ['max'] },
  paramountplus: { any: ['paramount'] },
  playstation: { any: ['playstation', 'psn', 'ps plus'] },
  googleplay: { any: ['google play', 'play pass'] },
  googledrive: { any: ['google drive'] },
  notion: { first: ['notion'] },
  githubcopilot: { any: ['github copilot', 'copilot'] },
  cursor: { first: ['cursor'] },
  medium: { first: ['medium'] },
  nordvpn: { any: ['nordvpn', 'nord vpn'] },
  expressvpn: { any: ['expressvpn', 'express vpn'] },
  proton: { first: ['proton'] },
  protonvpn: { any: ['protonvpn', 'proton vpn'] },
  '1password': { any: ['1password', 'one password'] },
  x: { first: ['x', 'twitter'] },
};

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** " apple music " — a name as whole words between spaces, so a phrase can be looked up as " phrase ". */
const spaced = (s: string) => ` ${words(s).join(' ')} `;

/** The phrases that mean a brand, with where they count. */
function phrases(b: { key: string; title: string }): { phrase: string; first: boolean }[] {
  const listed = BRAND_WORDS[b.key];
  if (listed) return [...(listed.any ?? []).map((phrase) => ({ phrase, first: false })), ...(listed.first ?? []).map((phrase) => ({ phrase, first: true }))];
  return [b.title, b.key].map((phrase) => ({ phrase, first: false }));
}

/** The logo a name points at (whole words, any case), or null: the first letter is drawn instead. */
export function matchBrand(name: string): string | null {
  const text = spaced(name);
  let best: { key: string; length: number } | null = null;
  for (const b of BRAND_LOGOS) {
    for (const { phrase, first } of phrases(b)) {
      const needle = spaced(phrase);
      if (needle.trim() === '' || !(first ? text.startsWith(needle) : text.includes(needle))) continue;
      if (!best || needle.length > best.length) best = { key: b.key, length: needle.length };
    }
  }
  return best ? best.key : null;
}

export const SUGGESTION_LIMIT = 4;

/**
 * Services to finish a typed name with (at most `limit`): the ones whose title starts with what was typed first,
 * then those with a word or phrase that does. Nothing once the name is exactly a title.
 */
export function brandSuggestions(typed: string, limit = SUGGESTION_LIMIT): { key: string; title: string }[] {
  const q = typed.trim().toLowerCase();
  if (q.length === 0) return [];
  const ranked: { key: string; title: string; rank: number }[] = [];
  for (const b of BRAND_LOGOS) {
    const title = b.title.toLowerCase();
    if (title === q) continue; // already this one ("Proton" still offers "Proton VPN")
    const rank = title.startsWith(q)
      ? 0
      : words(b.title).some((w) => w.startsWith(q))
        ? 1
        : phrases(b).some(({ phrase }) => phrase.startsWith(q) || words(phrase).some((w) => w.startsWith(q)))
          ? 2
          : null;
    if (rank !== null) ranked.push({ key: b.key, title: b.title, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank).slice(0, limit).map(({ key, title }) => ({ key, title }));
}

// ---------------------------------------------------------------------------
// The tile a logo sits on

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** WCAG relative luminance of "#RRGGBB". */
const luminance = (hex: string): number => {
  const n = parseInt(hex.replace('#', ''), 16);
  return 0.2126 * channel(((n >> 16) & 255) / 255) + 0.7152 * channel(((n >> 8) & 255) / 255) + 0.0722 * channel((n & 255) / 255);
};
/** WCAG contrast ratio of two "#RRGGBB" colours (1–21). */
export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Logos that must stay readable in their own colour: below this contrast the tile changes, never the logo (§7.5). */
export const LOGO_MIN_CONTRAST = 3;
const LIGHT_TILE = '#FFFFFF';
const DARK_TILE = '#1A1B26';

/**
 * The tile colour a logo is drawn on: the theme's neutral `track` when the logo's own colour reads on it; otherwise
 * white (a black logo in a dark theme: Notion, X, Medium…) or near-black (a pale logo in a light theme).
 */
export function logoTile(logoHex: string, trackHex: string): string {
  if (contrast(logoHex, trackHex) >= LOGO_MIN_CONTRAST) return trackHex;
  return contrast(logoHex, LIGHT_TILE) >= contrast(logoHex, DARK_TILE) ? LIGHT_TILE : DARK_TILE;
}

/** The stored logo, if this version still has it. */
export const shareLogo = (logo: string | null) => (brandLogo(logo) ? logo : null);

/** The letter drawn when there's no logo. */
export const monogram = (name: string): string => {
  const ch = name.trim().match(/\p{L}|\p{N}/u)?.[0];
  return ch ? ch.toLocaleUpperCase() : '?';
};

/** A stable pick from `count` colours for a name (the monogram's tint). */
export function nameHash(name: string, count: number): number {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return count > 0 ? h % count : 0;
}

// ---------------------------------------------------------------------------
// The bell (§8.7)

export interface ShareBellParams {
  shareId: string;
  name: string;
  logo: string | null;
  /** "YYYY-MM-DD": the bill this note is about. */
  billDate: string;
  members: { name: string; months: number }[];
}

/**
 * The bell's note for a share's latest bill, when someone hasn't paid: who, and for how many months. One per
 * share per billed month (`share:<id>:<YYYY-MM>`). Null when there's nothing to say (ended, nobody owes, no bill yet).
 */
export function shareBell(share: Share & { members: readonly ShareMember[] }, now: Date = new Date()): { dedupeKey: string; params: ShareBellParams } | null {
  if (share.ended_at !== null) return null;
  const month = lastBilledMonth(now, share.billing_day);
  const members = share.members
    .map((m) => ({ name: m.name, months: memberDues(share, m, now).owed.length }))
    .filter((m) => m.months > 0);
  if (members.length === 0) return null;
  const d = billDate(month, share.billing_day);
  const day = `${month}-${String(d.getDate()).padStart(2, '0')}`;
  return { dedupeKey: `share:${share.id}:${month}`, params: { shareId: share.id, name: share.name, logo: share.logo, billDate: day, members } };
}
