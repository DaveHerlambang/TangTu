// On the phone, react-native-keyboard-controller moves the screens above the keyboard (the form's bottom bar uses
// KeyboardStickyView, whose offset already drops the safe area); nothing to install here. The web twin
// (`keyboardViewport.web.ts`, 0.10.2) does it for the browser, where that library does nothing.

/** Web only: true while the page is fitted above an on-screen keyboard. Always false on the phone. */
export function useKeyboardFitted(): boolean {
  return false;
}

/** Web only: how much of the page's bottom the keyboard covers, for layers that stay put (a bottom sheet). The phone lifts them itself: 0. */
export function useKeyboardInset(): number {
  return 0;
}
