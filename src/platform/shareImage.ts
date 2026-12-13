/**
 * The bill as a picture (0.12.0, §4), on the phone: the card on screen is captured as a PNG file and handed to the
 * system share sheet, where the user picks WhatsApp or anything else. The web build has its own `shareImage.web.ts`
 * with the same exports.
 */
import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { DomainError } from '@/db/errors';

/** A captured card, ready to share. */
export interface CardImage {
  /** A file URI on the phone; a data URI on the web. */
  uri: string;
  /** The web's file for the browser's share sheet; null on the phone. */
  file: File | null;
}

type Target = Parameters<typeof captureRef>[0];

/** The card as a PNG. Done once the card is on screen, before the tap, so sharing starts at once. */
export async function captureCard(view: RefObject<HostInstance | null>, fileName: string): Promise<CardImage> {
  if (!view.current) throw new DomainError('share.picture');
  try {
    const uri = await captureRef(view as unknown as Target, { format: 'png', result: 'tmpfile', fileName: fileName.replace(/\.png$/, '') });
    return { uri: uri.startsWith('file://') ? uri : `file://${uri}`, file: null };
  } catch {
    throw new DomainError('share.picture');
  }
}

/** The system share sheet with the picture. Closing it is not an error. */
export async function shareCard(image: CardImage, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new DomainError('share.noSharing');
  await Sharing.shareAsync(image.uri, { mimeType: 'image/png', dialogTitle, UTI: 'public.png' });
}
