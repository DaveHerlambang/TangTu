// On the phone, react-native-keyboard-controller moves the screens above the keyboard (the form's bottom bar uses
// KeyboardStickyView, whose offset already drops the safe area); nothing to install here. The web twin
// (`keyboardViewport.web.ts`, 0.10.2) does it for the browser, where that library does nothing.

/** Web only: true while the page is fitted above an on-screen keyboard. Always false on the phone. */
export function useKeyboardFitted(): boolean {
  return false;
}
