import type { Language } from '@/i18n/core';

/**
 * Brand lines (docs/SPEC.md §0.1): the app's name and voice, not UI copy, so they never go through `t()`.
 * Change them only here. The name and the full name are the same in both languages; the tagline has one per
 * language since 0.6.5 (owner), with "Tanggal Tua" never translated.
 */
export const BRAND = {
  /** Shown on the phone and as the splash wordmark. */
  name: 'TangTu',
  /** Shown under the name: splash, About, store listing. */
  fullName: 'Tanggal Tua',
  /** Splash tagline, in the app's language (`BRAND.tagline[lang]`). */
  tagline: {
    en: 'Welcome to Tanggal Tua',
    id: 'Selamat Datang di Tanggal Tua',
  } satisfies Record<Language, string>,
} as const;
