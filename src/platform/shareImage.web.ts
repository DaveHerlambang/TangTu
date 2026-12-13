/**
 * The bill as a picture (0.12.0, §4), in the web app: the card on the page is drawn into a PNG (react-native-view-shot,
 * which uses html2canvas-pro on the web) and shared through the browser's share sheet where it can share files (the
 * iPhone: WhatsApp, Messages, Save Image…), else downloaded. Same exports as `shareImage.ts`.
 *
 * Safari only opens the share sheet straight after a tap, so the picture is made beforehand (when the card is on
 * screen) and the tap only shares it.
 */
import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { DomainError } from '@/db/errors';

export interface CardImage {
  uri: string;
  file: File | null;
}

type Target = Parameters<typeof captureRef>[0];

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function captureCard(view: RefObject<HostInstance | null>, fileName: string): Promise<CardImage> {
  if (!view.current || typeof document === 'undefined') throw new DomainError('share.picture');
  try {
    const uri = await captureRef(view as unknown as Target, { format: 'png', result: 'data-uri' });
    const blob = await (await fetch(uri)).blob();
    return { uri, file: new File([blob], fileName, { type: 'image/png' }) };
  } catch {
    throw new DomainError('share.picture');
  }
}

/** Share where the browser can share files, else download. A share the user closes is just closed. */
export async function shareCard(image: CardImage, dialogTitle: string): Promise<void> {
  const file = image.file;
  if (!file) throw new DomainError('share.picture');
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: dialogTitle });
      return;
    } catch (e) {
      if (isAbort(e)) return;
      // NotAllowedError and the like: download instead.
    }
  }
  download(file);
}
