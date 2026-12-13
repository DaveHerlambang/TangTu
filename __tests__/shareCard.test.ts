// The bill as a picture (0.12.0, §4): what the group card and the member card show, the band's colour (white text
// must read on it) and the file name. All pure; dates are local, so the tests build them locally.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { BRAND_LOGOS } from '@/brands/logos';
import type { ShareMember, ShareWithMembers } from '@/types/models';
import { BAND_MIN_CONTRAST, CARD_COLORS, CARD_RECENT_MONTHS, bandColor, bandTile, cardFileName, darken, groupCard, memberCard } from '@/utils/shareCard';
import { LOGO_MIN_CONTRAST, contrast } from '@/utils/shares';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10);
const member = (over: Partial<ShareMember> = {}): ShareMember => ({
  id: 'm1',
  share_id: 's1',
  name: 'Budi',
  start_month: '2026-08',
  end_month: null,
  position: 0,
  created_at: '2026-08-01T00:00:00.000Z',
  amounts: [{ from_month: '2026-08', amount: 37500 }],
  paid_months: 0,
  ...over,
});
const netflix = (members: ShareMember[], over: Partial<ShareWithMembers> = {}): ShareWithMembers => ({
  id: 's1',
  name: 'Netflix Premium',
  logo: 'netflix',
  billing_day: 5,
  price: 186000,
  slots: 5,
  wallet_id: null,
  category_id: null,
  ended_at: null,
  created_at: '2026-08-01T00:00:00.000Z',
  members,
  ...over,
});
const now = day(2026, 12, 13);

describe('the group card', () => {
  test('every member with what they owe, or paid, and the total still to collect', () => {
    const card = groupCard(
      netflix([
        member({ id: 'b', name: 'Budi', paid_months: 2 }),
        member({ id: 's', name: 'Sari', paid_months: 5 }),
        member({ id: 'd', name: 'Dimas', start_month: '2026-09', amounts: [{ from_month: '2026-09', amount: 37500 }], paid_months: 3 }),
      ]),
      now,
    );
    assert.equal(card.month, '2026-12');
    assert.deepEqual(
      card.rows.map((r) => [r.name, r.state, r.owed, r.owedAmount]),
      [
        ['Budi', 'owes', ['2026-10', '2026-11', '2026-12'], 112500],
        ['Sari', 'paid', [], 0],
        ['Dimas', 'owes', ['2026-12'], 37500],
      ],
    );
    assert.equal(card.owed, 150000);
    assert.equal(card.sameRate, 37500);
    assert.equal(card.rows[1].paidThrough, '2026-12');
  });

  test('before the bill day the month on the card is the previous one; a new member is "upcoming"', () => {
    const card = groupCard(netflix([member({ start_month: '2027-01', amounts: [{ from_month: '2027-01', amount: 37500 }] })]), day(2026, 12, 4));
    assert.equal(card.month, '2026-11');
    assert.equal(card.rows[0].state, 'upcoming');
    assert.equal(card.rows[0].firstMonth, '2027-01');
    assert.equal(card.owed, 0);
  });

  test('someone who left and owes nothing is not on the card; one who left and owes is', () => {
    const card = groupCard(
      netflix([
        member({ id: 'gone', name: 'Gone', end_month: '2026-09', paid_months: 2 }),
        member({ id: 'owes', name: 'Owes', end_month: '2026-09', paid_months: 1 }),
      ]),
      now,
    );
    assert.deepEqual(
      card.rows.map((r) => r.name),
      ['Owes'],
    );
    assert.equal(card.owed, 37500);
  });

  test('different amounts: no "per person" line', () => {
    const card = groupCard(netflix([member({ id: 'a' }), member({ id: 'b', amounts: [{ from_month: '2026-08', amount: 75000 }] })]), now);
    assert.equal(card.sameRate, null);
  });

  test('an ended share shows the month it ended in', () => {
    const card = groupCard(netflix([member()], { ended_at: new Date(2026, 9, 20).toISOString() }), now);
    assert.equal(card.month, '2026-10');
  });
});

describe('the member card', () => {
  test('what they owe, the last five billed months paid or not, and the next bill', () => {
    const card = memberCard(netflix([]), member({ paid_months: 2 }), now);
    assert.deepEqual(card.owed, ['2026-10', '2026-11', '2026-12']);
    assert.equal(card.owedAmount, 112500);
    assert.equal(card.paidThrough, '2026-09');
    assert.deepEqual(card.recent, [
      { month: '2026-08', paid: true },
      { month: '2026-09', paid: true },
      { month: '2026-10', paid: false },
      { month: '2026-11', paid: false },
      { month: '2026-12', paid: false },
    ]);
    assert.equal(card.nextBill?.getTime(), new Date(2027, 0, 5).getTime());
    assert.equal(card.rate, 37500);
  });

  test('only the latest five months, and fewer for someone new', () => {
    const long = memberCard(netflix([]), member({ start_month: '2026-01', amounts: [{ from_month: '2026-01', amount: 37500 }], paid_months: 10 }), now);
    assert.equal(long.recent.length, CARD_RECENT_MONTHS);
    assert.equal(long.recent[0].month, '2026-08');
    assert.deepEqual(
      long.recent.map((r) => r.paid),
      [true, true, true, false, false],
    );
    const fresh = memberCard(netflix([]), member({ start_month: '2026-12', amounts: [{ from_month: '2026-12', amount: 37500 }] }), now);
    assert.deepEqual(fresh.recent, [{ month: '2026-12', paid: false }]);
    const none = memberCard(netflix([]), member({ start_month: '2027-01', amounts: [{ from_month: '2027-01', amount: 37500 }] }), now);
    assert.deepEqual(none.recent, []);
    assert.equal(none.owedAmount, 0);
  });

  test('paid ahead: nothing owed, every billed month paid', () => {
    const card = memberCard(netflix([]), member({ paid_months: 7 }), now);
    assert.deepEqual(card.owed, []);
    assert.equal(card.paidThrough, '2027-02');
    assert.ok(card.recent.every((r) => r.paid));
  });
});

describe('the band', () => {
  test('white text reads on every service colour, and the logo reads on its tile', () => {
    for (const b of BRAND_LOGOS) {
      const band = bandColor(b.key, b.title);
      assert.ok(contrast(band, CARD_COLORS.onBand) >= BAND_MIN_CONTRAST, `${b.key}: ${band}`);
      assert.ok(contrast(b.hex, bandTile(b.hex)) >= LOGO_MIN_CONTRAST, `${b.key} on ${bandTile(b.hex)}`);
    }
  });

  test('a colour that already reads stays as it is; Spotify green gets just darker', () => {
    assert.equal(bandColor('x', 'X'), '#000000');
    assert.equal(bandColor('netflix', 'Netflix'), '#E50914');
    const green = bandColor('spotify', 'Spotify');
    assert.notEqual(green, '#1ED760');
    assert.ok(contrast(darken(green, 1 / 0.92), '#FFFFFF') < BAND_MIN_CONTRAST, 'one step lighter would not read');
  });

  test('no logo: the tint the name picks, readable with white text', () => {
    for (const name of ['Disney+ Hotstar', 'Prime Video', 'Kantor', 'A']) {
      const band = bandColor(null, name);
      assert.equal(band, bandColor(null, name));
      assert.ok(contrast(band, CARD_COLORS.onBand) >= BAND_MIN_CONTRAST, `${name}: ${band}`);
    }
    assert.equal(bandColor('not-a-logo', 'Kantor'), bandColor(null, 'Kantor'));
  });

  test('the card body text reads (4.5:1) on white', () => {
    for (const color of [CARD_COLORS.text, CARD_COLORS.muted, CARD_COLORS.paid, CARD_COLORS.paidInk]) assert.ok(contrast(color, CARD_COLORS.body) >= 4.5, color);
    assert.ok(contrast(CARD_COLORS.openRing, CARD_COLORS.body) >= 3, 'the open month ring');
  });
});

test('the file name: letters and digits, the month, and the member when it is theirs', () => {
  assert.equal(cardFileName('Netflix Premium', null, now), 'tangtu-netflix-premium-2026-12.png');
  assert.equal(cardFileName('Spotify Premium Family', 'Budi Santoso', now), 'tangtu-spotify-premium-family-budi-santoso-2026-12.png');
  assert.equal(cardFileName('Disney+ Hotstar', 'Renée', now), 'tangtu-disney-hotstar-renee-2026-12.png');
  assert.equal(cardFileName('!!!', '???', now), 'tangtu-2026-12.png');
});
