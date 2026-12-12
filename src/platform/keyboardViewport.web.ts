// The web app above the on-screen keyboard (0.10.2, docs/SPEC.md §13.9).
//
// react-native-keyboard-controller does nothing in a browser, so on the iPhone the add/edit form's bottom bar (the day,
// the note and Save) stayed at the bottom of the page when the keyboard opened, and only Safari's own pan towards the
// focused field brought the note up. iOS 27's taller keyboard toolbar (the arrows and the tick) made that pan come up
// short: the note sat under the toolbar and the keyboard. So, while a keyboard is open, the page is sized to the part
// of the screen that is still visible (`visualViewport`, which excludes the keyboard and its toolbar, whatever their
// height) and Safari's pan is undone: every screen then lays out above the keyboard, and the bottom bar sits right on
// top of it. With the keyboard closed (or while pinch-zoomed) the page goes back to its 100dvh from index.html.
import { useSyncExternalStore } from 'react';

import { keyboardFitHeight } from '@/utils/keyboardFit';

let fitted = false;
const listeners = new Set<() => void>();

function install(): void {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const sized = [document.documentElement, document.body];
  let frame = 0;

  const apply = () => {
    frame = 0;
    const root = document.getElementById('root');
    const height = keyboardFitHeight(window.innerHeight, viewport.height, viewport.scale);
    const targets = root ? [...sized, root] : sized;
    const was = fitted;
    if (height !== null) {
      for (const el of targets) el.style.height = `${height}px`;
      fitted = true;
      // Safari has panned the page to show the field; the page now fits what is visible, so pan back to the top.
      if (window.scrollY !== 0 || viewport.offsetTop !== 0) window.scrollTo(0, 0);
    } else if (fitted) {
      for (const el of targets) el.style.removeProperty('height');
      fitted = false;
    }
    if (fitted !== was) listeners.forEach((l) => l());
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(apply);
  };
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') install();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * True while the page is fitted above an on-screen keyboard. A bar at the bottom then drops its safe-area padding:
 * the home indicator is under the keyboard, and the padding would only leave a gap above it.
 */
export function useKeyboardFitted(): boolean {
  return useSyncExternalStore(subscribe, () => fitted, () => false);
}
