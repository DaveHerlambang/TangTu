import { isConnectionFailure } from '@/db/db';
import { DomainError } from '@/db/errors';

/**
 * Why a sign-in was refused, in words the person can act on (0.6.6). Before, every refusal read "That email and
 * password don't match an account", which sent the owner hunting for a wrong password when the account was
 * waiting for confirmation or Supabase was pausing sign-ins after too many tries. Pure, so the tests can check it.
 */
export function signInError(error: { message?: string; code?: string; status?: number }): DomainError {
  if (isConnectionFailure(error, error.status)) return new DomainError('connection');
  if (error.code === 'email_not_confirmed') return new DomainError('auth.notConfirmed');
  if (error.code === 'over_request_rate_limit' || error.status === 429) return new DomainError('auth.tooMany');
  return new DomainError('auth.invalid');
}
