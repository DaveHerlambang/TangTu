// The web app above the on-screen keyboard (0.10.2, docs/SPEC.md §13.9).
//
// react-native-keyboard-controller does nothing in a browser, so on the iPhone the add/edit form's bottom bar (the day,
// the note and Save) stayed at the bottom of the page when the keyboard opened, and only Safari's own pan towards the
// focused field brought the note up. iOS 27's taller keyboard toolbar (the arrows and the tick) made that pan come up
// short: the note sat under the toolbar and the keyboard. So, while a keyboard is open, the page is sized to the part
// of the screen that is still visible (`visualViewport`, which excludes the keyboard and its toolbar, whatever their
// height) and Safari's pan is undone: every screen then lays out above the keyboard, and the bottom bar sits right on
// top of it. With the keyboard closed (or while pinch-zoomed) the page goes back to its 100dvh from index.html.
//
// 0.11.1 — the same fix for every other field. Safari's pan is what used to bring a field in the middle of a scrolling
// screen (a wallet's starting balance, a member's amount, the sign-in password) above the keyboard; undoing the pan
// left that field in the part of the scroll area the shrunk page cut off, hidden behind the keyboard. So once the page
// is fitted, the focused field is scrolled into the visible part by hand (`revealFocusedField`), again whenever the
// visible part changes (the keyboard's slide, iOS 27's toolbar coming and going between fields). Fixed layers, which
// stay anchored to the full-height page, lift by `useKeyboardInset` (the bottom sheets).
import { useSyncExternalStore } from 'react';

import { fieldScrollDelta, keyboardFitHeight, keyboardInset } from '@/utils/keyboardFit';

let fitted = false;
let inset = 0;
let lastHeight: number | null = null;
const listeners = new Set<() => void>();

/** Text fields only: a checkbox or a button doesn't open a keyboard. */
const TEXT_INPUT_TYPES = new Set(['', 'text', 'search', 'email', 'password', 'number', 'tel', 'url']);
function isTextField(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(el.type);
  return el.isContentEditable;
}

/** The nearest ancestor that scrolls vertically and has something to scroll (a screen's ScrollView). */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const overflow = getComputedStyle(p).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

/** Scrolls the focused text field into the part of the page the keyboard leaves visible. A field outside any scroll area stays. */
function revealFocusedField(viewport: VisualViewport): void {
  const field = document.activeElement;
  if (!fitted || !isTextField(field)) return;
  const parent = scrollParent(field);
  if (!parent) return;
  const rect = field.getBoundingClientRect();
  // The part of the scroll area that is on screen: the page fits the visible part, so only the scroll area's own edges can cut.
  const box = parent.getBoundingClientRect();
  const top = Math.max(viewport.offsetTop, box.top);
  const bottom = Math.min(viewport.offsetTop + viewport.height, box.bottom);
  const delta = fieldScrollDelta(rect, { top, height: bottom - top });
  if (delta !== 0) parent.scrollTop += delta;
}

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
    const wasInset = inset;
    inset = keyboardInset(window.innerHeight, viewport.height, viewport.offsetTop, viewport.scale);
    if (height !== null) {
      for (const el of targets) el.style.height = `${height}px`;
      fitted = true;
      // Safari has panned the page to show the field; the page now fits what is visible, so pan back to the top.
      if (window.scrollY !== 0 || viewport.offsetTop !== 0) window.scrollTo(0, 0);
      // The visible part changed (the keyboard slid up, the toolbar came or went): the focused field may have too.
      if (height !== lastHeight) revealFocusedField(viewport);
    } else if (fitted) {
      for (const el of targets) el.style.removeProperty('height');
      fitted = false;
    }
    lastHeight = height;
    if (fitted !== was || inset !== wasInset) listeners.forEach((l) => l());
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(apply);
  };
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  // Focusing a field opens the keyboard a moment later, in steps (the toolbar can follow): look again as it settles.
  document.addEventListener('focusin', (e) => {
    if (!isTextField(e.target as Element | null)) return;
    for (const delay of [60, 250, 600]) setTimeout(() => revealFocusedField(viewport), delay);
  });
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

/** How much of the bottom of the page the keyboard covers (px), 0 without one. Fixed layers lift by it. */
export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, () => inset, () => 0);
}
