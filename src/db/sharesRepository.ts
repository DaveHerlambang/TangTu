/**
 * All data access for shared subscriptions — Patungan (0.11.0, §3, §4): `shares`, `share_members`,
 * `share_amounts`, and the payments (income transactions linked to a member). Row level security keeps every call
 * to the signed-in account's rows; the schema checks every rule here again (supabase/migrations/…_shares.sql).
 *
 * A share and its members are saved together, in one call (`put_share`), so an edit never leaves half a share.
 * What members owe is not stored: `@/utils/shares` works it out from these rows and their paid months.
 */
import type { Database, Json } from '@/db/database.types';
import { fetchAll, iso, isId, isoOrNull, must, type Db } from '@/db/db';
import { DomainError } from '@/db/errors';
import { createTransaction } from '@/db/transactionsRepository';
import type { Id, Share, ShareAmount, ShareBill, ShareMember, ShareWithMembers } from '@/types/models';
import { cleanName, isMonthKey, MEMBER_NAME_MAX, SHARE_NAME_MAX, SHARE_SLOTS_MAX, sortAmounts } from '@/utils/shares';

type ShareRow = Database['public']['Tables']['shares']['Row'];
type MemberRow = Database['public']['Tables']['share_members']['Row'];

/** The largest price or amount the schema takes (15 digits). */
export const SHARE_AMOUNT_MAX = 999_999_999_999_999;

const SHARE_COLUMNS = 'id, name, logo, billing_day, price, slots, wallet_id, category_id, ended_at, created_at';
const MEMBER_COLUMNS = 'id, share_id, name, start_month, end_month, position, created_at';

const toShare = (r: Omit<ShareRow, 'user_id' | 'category_kind'>): Share => ({
  id: r.id,
  name: r.name,
  logo: r.logo,
  billing_day: r.billing_day,
  price: Number(r.price),
  slots: r.slots,
  wallet_id: r.wallet_id,
  category_id: r.category_id,
  ended_at: isoOrNull(r.ended_at),
  created_at: iso(r.created_at),
});

const toMember = (r: Omit<MemberRow, 'user_id'>, amounts: readonly ShareAmount[], paid: number): ShareMember => ({
  id: r.id,
  share_id: r.share_id,
  name: r.name,
  start_month: r.start_month,
  end_month: r.end_month,
  position: r.position,
  created_at: iso(r.created_at),
  amounts: sortAmounts(amounts),
  paid_months: paid,
});

/** Active shares first (oldest first), ended ones after; members in their order. */
export const sortShares = (list: readonly ShareWithMembers[]): ShareWithMembers[] =>
  [...list].sort(
    (a, b) => Number(a.ended_at !== null) - Number(b.ended_at !== null) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );

/** Every share with its members, their amount history and the months their payments settled. */
export async function listShares(db: Db, onlyId?: Id): Promise<ShareWithMembers[]> {
  if (onlyId !== undefined && !isId(onlyId)) return [];
  const [shares, members, amounts, paid, bills] = await Promise.all([
    fetchAll((from, to) => {
      const q = db.from('shares').select(SHARE_COLUMNS);
      return (onlyId ? q.eq('id', onlyId) : q).order('created_at').order('id').range(from, to);
    }),
    fetchAll((from, to) => {
      const q = db.from('share_members').select(MEMBER_COLUMNS);
      return (onlyId ? q.eq('share_id', onlyId) : q).order('position').order('created_at').order('id').range(from, to);
    }),
    fetchAll((from, to) => db.from('share_amounts').select('member_id, from_month, amount').order('member_id').order('from_month').range(from, to)),
    fetchAll((from, to) =>
      db.from('transactions').select('id, share_member_id, share_months').not('share_member_id', 'is', null).order('id').range(from, to),
    ),
    shareBills(db, onlyId),
  ]);
  const amountsOf = new Map<Id, ShareAmount[]>();
  for (const a of amounts) {
    const list = amountsOf.get(a.member_id) ?? [];
    list.push({ from_month: a.from_month, amount: Number(a.amount) });
    amountsOf.set(a.member_id, list);
  }
  const paidOf = new Map<Id, number>();
  for (const t of paid) if (t.share_member_id) paidOf.set(t.share_member_id, (paidOf.get(t.share_member_id) ?? 0) + (t.share_months ?? 0));
  const membersOf = new Map<Id, ShareMember[]>();
  for (const m of members) {
    const list = membersOf.get(m.share_id) ?? [];
    list.push(toMember(m, amountsOf.get(m.id) ?? [], paidOf.get(m.id) ?? 0));
    membersOf.set(m.share_id, list);
  }
  return sortShares(
    shares.map((s) => ({
      ...toShare(s),
      members: membersOf.get(s.id) ?? [],
      ...(bills ? { bill: bills.get(s.id) ?? null } : null),
    })),
  );
}

/**
 * The shares shown as bills (0.14.0), by share id. Null when the database can't say (no 0.14.0 migration yet): the
 * shares still load, and saving them leaves their bills alone.
 */
async function shareBills(db: Db, onlyId?: Id): Promise<Map<Id, ShareBill> | null> {
  try {
    const rows = await fetchAll((from, to) => {
      const q = db.from('bills').select('id, share_id, first_due, wallet_id, category_id, created_at').not('share_id', 'is', null);
      return (onlyId ? q.eq('share_id', onlyId) : q).order('id').range(from, to);
    });
    const map = new Map<Id, ShareBill>();
    for (const r of rows) {
      if (r.share_id) map.set(r.share_id, { id: r.id, first_due: r.first_due, wallet_id: r.wallet_id, category_id: r.category_id, created_at: iso(r.created_at) });
    }
    return map;
  } catch (e) {
    if (e instanceof DomainError) throw e;
    return null;
  }
}

export async function getShare(db: Db, id: Id): Promise<ShareWithMembers | null> {
  return (await listShares(db, id))[0] ?? null;
}

export interface ShareMemberInput {
  /** Absent for a new member. */
  id?: Id;
  name: string;
  /** "YYYY-MM". */
  startMonth: string;
  endMonth: string | null;
  /** Oldest first; at least one. */
  amounts: readonly ShareAmount[];
}

export interface ShareInput {
  name: string;
  /** A logo key (`@/brands/logos`), or null for the first letter. */
  logo: string | null;
  billingDay: number;
  price: number;
  slots: number;
  walletId: Id | null;
  categoryId: Id | null;
  /** In the order shown. Members left out are removed (only those without payments: the editor ends the others). */
  members: readonly ShareMemberInput[];
}

const isAmount = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= SHARE_AMOUNT_MAX;

/** The rules the app checks before saving (the schema checks them again). Returns the cleaned names. */
export function cleanShare(input: ShareInput): { name: string; members: string[] } {
  const name = cleanName(input.name, SHARE_NAME_MAX);
  if (!name) throw new DomainError('share.nameEmpty');
  if (!isAmount(input.price)) throw new DomainError('share.price');
  if (!Number.isInteger(input.slots) || input.slots < 1 || input.slots > SHARE_SLOTS_MAX) throw new Error('share slots out of range');
  if (!Number.isInteger(input.billingDay) || input.billingDay < 1 || input.billingDay > 31) throw new Error('share billing day out of range');
  const members = input.members.map((m) => {
    const memberName = cleanName(m.name, MEMBER_NAME_MAX);
    if (!memberName) throw new DomainError('share.memberName');
    if (m.amounts.length === 0 || !m.amounts.every((a) => isAmount(a.amount))) throw new DomainError('share.amount');
    if (!isMonthKey(m.startMonth) || (m.endMonth !== null && (!isMonthKey(m.endMonth) || m.endMonth < m.startMonth))) {
      throw new Error('share member months out of range');
    }
    if (!m.amounts.every((a) => isMonthKey(a.from_month))) throw new Error('share amount month out of range');
    return memberName;
  });
  return { name, members };
}

/**
 * Writes a share and its members as given (`put_share`); returns its id. `bill` (0.14.0): undefined leaves its bill as
 * it is (the three-argument call, which works before the 0.14.0 migration too); null removes it; an object makes or
 * changes it, in the same transaction.
 */
async function put(
  db: Db,
  share: Record<string, Json>,
  members: Record<string, Json>[],
  amounts: Record<string, Json>[],
  bill?: Record<string, Json> | null,
): Promise<Id> {
  const id = must(
    bill === undefined
      ? await db.rpc('put_share', { p_share: share, p_members: members, p_amounts: amounts })
      : await db.rpc('put_share', { p_share: share, p_members: members, p_amounts: amounts, p_bill: bill }),
  );
  if (typeof id !== 'string') throw new Error('put_share returned no id');
  return id;
}

/**
 * Saves a new share (`id` null) or an edit. `endedAt` is kept as it is (ending is its own action). Members keep
 * their ids; amounts are replaced by the history given.
 */
export async function saveShare(
  db: Db,
  id: Id | null,
  input: ShareInput,
  endedAt: string | null = null,
  /** Shown as a bill (0.14.0): see `put`. */
  bill?: { firstDue: string; walletId: Id | null; categoryId: Id | null } | null,
): Promise<Id> {
  const clean = cleanShare(input);
  const members = input.members.map((m, i) => ({
    key: m.id ?? `new-${i}`,
    ...(m.id ? { id: m.id } : null),
    name: clean.members[i],
    start_month: m.startMonth,
    end_month: m.endMonth,
    position: i,
  }));
  const amounts = input.members.flatMap((m, i) =>
    sortAmounts(m.amounts).map((a) => ({ member: members[i].key, from_month: a.from_month, amount: a.amount })),
  );
  return put(
    db,
    {
      ...(id ? { id } : null),
      name: clean.name,
      logo: input.logo,
      billing_day: input.billingDay,
      price: input.price,
      slots: input.slots,
      wallet_id: input.walletId,
      category_id: input.categoryId,
      ended_at: endedAt,
    },
    members,
    amounts,
    bill === undefined ? undefined : bill === null ? null : { first_due: bill.firstDue, wallet_id: bill.walletId, category_id: bill.categoryId },
  );
}

/** Writes a share back exactly as it was (same ids and dates): Undo after an edit or a delete. */
export async function putShare(db: Db, s: ShareWithMembers): Promise<void> {
  await put(
    db,
    {
      id: s.id,
      name: s.name,
      logo: s.logo,
      billing_day: s.billing_day,
      price: s.price,
      slots: s.slots,
      wallet_id: s.wallet_id,
      category_id: s.category_id,
      ended_at: s.ended_at,
      created_at: s.created_at,
    },
    s.members.map((m) => ({
      key: m.id,
      id: m.id,
      name: m.name,
      start_month: m.start_month,
      end_month: m.end_month,
      position: m.position,
      created_at: m.created_at,
    })),
    s.members.flatMap((m) => m.amounts.map((a) => ({ member: m.id, from_month: a.from_month, amount: a.amount }))),
    s.bill === undefined
      ? undefined
      : s.bill === null
        ? null
        : { id: s.bill.id, first_due: s.bill.first_due, wallet_id: s.bill.wallet_id, category_id: s.bill.category_id, created_at: s.bill.created_at },
  );
}

/**
 * Deletes a share that has no payments (one with payments is ended instead: the payments must keep pointing at
 * their members) and returns it for Undo.
 */
export async function deleteShare(db: Db, id: Id): Promise<ShareWithMembers> {
  const s = await getShare(db, id);
  if (!s) throw new DomainError('share.notFound');
  must(await db.from('shares').delete().eq('id', id));
  return s;
}

/** Ends a share (`at`, ISO UTC) or starts it again (null): no months are billed after its end. */
export async function setShareEnded(db: Db, id: Id, at: string | null): Promise<void> {
  if (!isId(id)) throw new DomainError('share.notFound');
  must(await db.from('shares').update({ ended_at: at }).eq('id', id));
}

export interface SharePayment {
  shareId: Id;
  memberId: Id;
  /** Months settled, oldest first (at least one). */
  months: number;
  amount: number;
  walletId?: Id;
  categoryId: Id;
  note: string;
  /** ISO UTC. */
  occurredAt: string;
}

/**
 * Records a member's payment: one income transaction linked to them, settling `months` of their months. The
 * wallet and category become the share's defaults for the next payment. Returns the transaction's id (Undo
 * deletes it, and the months are owed again).
 */
export async function recordSharePayment(db: Db, p: SharePayment): Promise<Id> {
  if (!Number.isSafeInteger(p.months) || p.months < 1) throw new DomainError('share.months');
  const id = await createTransaction(db, {
    kind: 'INCOME',
    amount: p.amount,
    currency: 'IDR',
    categoryId: p.categoryId,
    ...(p.walletId ? { walletId: p.walletId } : null),
    note: p.note,
    occurredAt: p.occurredAt,
    shareMemberId: p.memberId,
    shareMonths: p.months,
  });
  // Remembering the choice is a convenience: the payment is saved either way.
  await db
    .from('shares')
    .update({ category_id: p.categoryId, ...(p.walletId ? { wallet_id: p.walletId } : null) })
    .eq('id', p.shareId)
    .then(
      () => undefined,
      () => undefined,
    );
  return id;
}
