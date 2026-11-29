// What the user reads when something fails (§6.5): their language, never a technical message (0.4.1, K2).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { signInError } from '@/auth/signInError';
import { DomainError, unlessGone } from '@/db/errors';
import { makeTranslator } from '@/i18n/core';
import { errorAlert } from '@/utils/errorMessage';

test('an unexpected error shows plain words in both languages, not its own message', () => {
  const crash = new Error('SQLITE_BUSY: database is locked');
  const en = errorAlert(crash, makeTranslator('en'));
  const id = errorAlert(crash, makeTranslator('id'));
  assert.equal(en.message, 'Please try again. If it keeps happening, close TangTu and open it again.');
  assert.equal(id.message, 'Coba lagi ya. Kalau masih terjadi, tutup TangTu lalu buka lagi.');
  assert.doesNotMatch(en.message + id.message, /SQLITE/);
});

test('a known problem still explains itself', () => {
  assert.equal(errorAlert(new DomainError('backup.notApp'), makeTranslator('en')).message, "That file isn't a TangTu backup.");
});

test('a refused sign-in says why, when Supabase tells (0.6.6)', () => {
  assert.equal(signInError({ code: 'email_not_confirmed', status: 400, message: 'Email not confirmed' }).code, 'auth.notConfirmed');
  assert.equal(signInError({ code: 'over_request_rate_limit', status: 429, message: 'Request rate limit reached' }).code, 'auth.tooMany');
  assert.equal(signInError({ status: 429, message: 'Too many requests' }).code, 'auth.tooMany');
  assert.equal(signInError({ code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' }).code, 'auth.invalid');
  assert.equal(signInError({ status: 0, message: 'Failed to fetch' }).code, 'connection');
  const en = makeTranslator('en');
  assert.match(errorAlert(signInError({ code: 'email_not_confirmed' }), en).message, /isn't confirmed/);
  assert.match(errorAlert(signInError({ code: 'email_not_confirmed' }), makeTranslator('id')).message, /belum dikonfirmasi/);
});

test('undoing an add: already gone is fine, anything else still reaches the user (0.6.6)', async () => {
  await assert.doesNotReject(Promise.reject(new DomainError('transaction.notFound')).catch(unlessGone('transaction.notFound')));
  await assert.rejects(Promise.reject(new DomainError('connection')).catch(unlessGone('transaction.notFound')), (e: unknown) => e instanceof DomainError && e.code === 'connection');
  await assert.rejects(Promise.reject(new Error('boom')).catch(unlessGone('transaction.notFound')), /boom/);
});
