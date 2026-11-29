import type { Translator } from '@/i18n/core';
import type { Wallet } from '@/types/models';

/** A wallet's shown name: what the user typed, or the main wallet's name in the app's language (0.7.0). */
export const walletName = (w: Pick<Wallet, 'name'>, { t }: Pick<Translator, 't'>): string => w.name ?? t('wallet.main');
