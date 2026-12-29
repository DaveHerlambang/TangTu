import '../../global.css';
// Web only (0.10.2): keeps the page above the on-screen keyboard; nothing on the phone.
import '@/platform/keyboardViewport';

import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold, useFonts } from '@expo-google-fonts/nunito';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { DialogHost } from '@/components/DialogHost';
import { ThemedSplash } from '@/components/ThemedSplash';
import { ToastHost } from '@/components/ToastHost';
import { useActivityEvents } from '@/hooks/useActivityEvents';
import { useAutoBackup } from '@/hooks/useAutoBackup';
import { useCardBills } from '@/hooks/useCardBills';
import { usePrefsSync } from '@/hooks/usePrefsSync';
import { useHideAmountsInBackground } from '@/hooks/useAmounts';
import { useWideGutter } from '@/hooks/useWideLayout';
import { useT } from '@/i18n';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/themes';

// Dev-only tools. `__DEV__` is inlined as `false` in production bundles, so Metro drops this
// branch *before* collecting dependencies and the module never ships (a top-level `import`
// would still be bundled even if the JSX were never rendered).
const DevToolsGear = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- the conditional require is what lets Metro strip it
    (require('@/components/DevToolsGear') as typeof import('@/components/DevToolsGear')).DevToolsGear
  : null;

/**
 * Home sits under every screen, also one opened straight from a URL (the web app reloaded on /settings, 0.6.0):
 * so there is always a way back — the iPhone's Home Screen app has no browser Back button.
 */
export const unstable_settings = { anchor: '(tabs)' };

// Keep the native splash up while the fonts and the saved session load; the themed splash takes over
// from it (see ThemedSplash) so there's never a blank frame in between.
void SplashScreen.preventAutoHideAsync().catch(() => {});
const hideNativeSplash = () => void SplashScreen.hideAsync().catch(() => {});

/** Shown underneath the native splash while loading; matches its color. */
function Loading() {
  return <View style={{ flex: 1, backgroundColor: '#1A1B26' }} />;
}

/**
 * What runs only while someone is signed in: the bell's checks, the preferences that follow the account, the
 * automatic backup (0.13.0) and the card bills recorded by themselves (0.15.0).
 */
function SignedInEffects() {
  useActivityEvents();
  usePrefsSync();
  useAutoBackup();
  useCardBills();
  return null;
}

function ThemedStack() {
  useHideAmountsInBackground();
  const { status } = useAuth();
  const { theme } = useTheme();
  const { t } = useT();
  const c = theme.colors;
  const signedIn = status === 'signedIn';
  // A wide web window: every screen but Home (layout E, in the tabs) is a centred column (0.6.0).
  const gutter = useWideGutter();
  // Once per launch: the greeting covers the first render, then fades to reveal the app.
  const [greeting, setGreeting] = useState(true);
  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          contentStyle: [{ backgroundColor: c.background }, gutter],
          headerStyle: { backgroundColor: c.background },
          headerTintColor: c.text,
          headerTitleStyle: { fontFamily: fonts.extrabold, color: c.text },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          animation: 'slide_from_right',
        }}
      >
        {/*
          Every screen is singular (0.4.2, B10): a second tap while the first screen is still opening brings the
          same screen forward instead of stacking a copy — on a slow phone "+ New" opened two editors. `true` keys
          a screen by its path ([id], [date]); the editors keyed by a query parameter say which one.
          Since 0.5.0 everything but `sign-in` needs someone signed in (Stack.Protected, §4).
        */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: c.background } }} />
          <Stack.Screen name="settings" options={{ title: t('screen.settings') }} dangerouslySingular />
          <Stack.Screen name="categories" options={{ title: t('screen.categories') }} dangerouslySingular />
          <Stack.Screen name="wallets" options={{ title: t('screen.wallets') }} dangerouslySingular />
          {/* Backups in the Database (0.13.0) and the review before a restore. */}
          <Stack.Screen name="backups" options={{ title: t('screen.backups') }} dangerouslySingular />
          <Stack.Screen
            name="backup/restore"
            options={{ title: t('screen.restoreReview') }}
            dangerouslySingular={(name, params) => `${name}:${String(params.id ?? params.source ?? '')}`}
          />
          <Stack.Screen
            name="wallet/edit"
            options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            dangerouslySingular={(name, params) => `${name}:${String(params.id ?? params.kind ?? 'new')}`}
          />
          {/* A credit card's own screen (0.15.0, option B): its title is the card's name. */}
          <Stack.Screen name="wallet/[id]" options={{ title: '' }} dangerouslySingular />
          <Stack.Screen name="move/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} dangerouslySingular />
          {/* Shared subscriptions (0.11.0): the title is the subscription's name. A title is set here too: until the
              screen has loaded and sets its own, the header would show the route's file name. */}
          <Stack.Screen name="share/[id]" options={{ title: '' }} dangerouslySingular />
          {/* The bill as a picture (0.12.0): one card per share, or per member of it. */}
          <Stack.Screen
            name="share/card"
            options={{ title: '', presentation: 'modal', animation: 'slide_from_bottom' }}
            dangerouslySingular={(name, params) => `${name}:${String(params.id ?? '')}:${String(params.member ?? '')}`}
          />
          <Stack.Screen
            name="share/edit"
            options={{ title: '', presentation: 'modal', animation: 'slide_from_bottom' }}
            dangerouslySingular={(name, params) => `${name}:${String(params.id ?? 'new')}`}
          />
          {/* A bill of its own (0.14.0); a shared subscription's bill is changed from the share. */}
          <Stack.Screen
            name="bill/edit"
            options={{ title: '', presentation: 'modal', animation: 'slide_from_bottom' }}
            dangerouslySingular={(name, params) => `${name}:${String(params.id ?? 'new')}`}
          />
          <Stack.Screen
            name="category/edit"
            options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            dangerouslySingular={(name, params) => `${name}:${String(params.id ?? 'new')}`}
          />
          {/* Titles come from the screens themselves (the category's name, the day); empty until they have loaded. */}
          <Stack.Screen name="category/[id]" options={{ title: '' }} dangerouslySingular />
          <Stack.Screen name="day/[date]" options={{ title: '' }} dangerouslySingular />
          <Stack.Screen name="notifications" options={{ title: t('screen.notifications') }} dangerouslySingular />
          <Stack.Screen
            name="whats-new"
            options={{ title: t('screen.whatsNew') }}
            dangerouslySingular={(name, params) => `${name}:${String(params.version ?? '')}`}
          />
          <Stack.Screen name="transaction/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} dangerouslySingular />
          <Stack.Screen name="transaction/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} dangerouslySingular />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} dangerouslySingular />
        </Stack.Protected>
      </Stack>
      {signedIn ? <SignedInEffects /> : null}
      {__DEV__ && DevToolsGear && signedIn ? <DevToolsGear /> : null}
      <ToastHost />
      <DialogHost />
      {greeting && <ThemedSplash onShown={hideNativeSplash} onDone={() => setGreeting(false)} />}
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  // Safety net: never leave the native splash up if something goes wrong before the app renders.
  useEffect(() => {
    const t = setTimeout(hideNativeSplash, 5000);
    return () => clearTimeout(t);
  }, []);

  // On a font error we still render; text falls back to the system font.
  if (!fontsLoaded && !fontError) return <Loading />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <AuthProvider>
          <ThemeProvider>
            <AuthGate />
          </ThemeProvider>
        </AuthProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

/** Until the saved session is read (from the device, no network) nothing is guarded yet: show the splash colour. */
function AuthGate() {
  const { status } = useAuth();
  if (status === 'loading') return <Loading />;
  return <ThemedStack />;
}
