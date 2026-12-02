// Preferences that follow the account (0.9.0): which side wins, and the account's copy is untrusted like a backup.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { ACCOUNT_PREFS_KEY, pickSynced, planPrefsSync, readAccountPrefs } from '@/utils/prefsSync';

const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-02T10:00:00.000Z';
const remote = (prefs: Record<string, unknown>, updatedAt = T1) => readAccountPrefs({ [ACCOUNT_PREFS_KEY]: { prefs, updatedAt } });

describe('which side wins', () => {
  test('a fresh install (never changed here) takes the account’s: the iPhone icon added again keeps Pitch Black and day 31', () => {
    assert.deepEqual(planPrefsSync(null, remote({ defaultTheme: 'black', periodStartDay: 31 })), {
      action: 'apply',
      prefs: { defaultTheme: 'black', periodStartDay: 31 },
      updatedAt: T1,
    });
  });
  test('an account without any takes this device’s (the first device on 0.9.0, or a new account)', () => {
    assert.deepEqual(planPrefsSync(null, null), { action: 'push' });
    assert.deepEqual(planPrefsSync(T1, null), { action: 'push' });
  });
  test('otherwise the newer change wins; the same time means nothing to do', () => {
    assert.equal(planPrefsSync(T1, remote({ defaultTheme: 'light' }, T2)).action, 'apply', 'changed on another device later');
    assert.equal(planPrefsSync(T2, remote({ defaultTheme: 'light' }, T1)).action, 'push', 'changed here later (e.g. while offline)');
    assert.equal(planPrefsSync(T1, remote({ defaultTheme: 'light' }, T1)).action, 'none');
  });
});

describe('the account’s copy', () => {
  test('keeps only the preferences that follow the account, with valid values', () => {
    assert.deepEqual(remote({ defaultTheme: 'black', language: 'id', periodStartDay: 31, countMoves: true, devToolsHidden: true, evil: 1 })?.prefs, {
      defaultTheme: 'black',
      language: 'id',
      periodStartDay: 31,
      countMoves: true,
    });
    assert.deepEqual(remote({ defaultTheme: 'neon', periodStartDay: 40 })?.prefs, {});
  });
  test('missing, damaged or without a valid time counts as none', () => {
    assert.equal(readAccountPrefs(null), null);
    assert.equal(readAccountPrefs({}), null);
    assert.equal(readAccountPrefs({ [ACCOUNT_PREFS_KEY]: 'x' }), null);
    assert.equal(readAccountPrefs({ [ACCOUNT_PREFS_KEY]: { prefs: { defaultTheme: 'black' }, updatedAt: 'yesterday' } }), null);
  });
  test('what is sent: the four preferences, not the dev tools switch', () => {
    assert.deepEqual(
      Object.keys(pickSynced({ defaultTheme: 'black', language: 'en', periodStartDay: 25, countMoves: false, devToolsHidden: true } as never)),
      ['defaultTheme', 'language', 'periodStartDay', 'countMoves'],
    );
  });
});
