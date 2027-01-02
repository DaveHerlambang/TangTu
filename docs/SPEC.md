# TangTu (Tanggal Tua) — product spec

*TracKar's sister app: a personal money tracker. This started as the project brief; it is now the
living spec. Decisions made since are written into the sections they affect and logged in §16.*

> **For the AI starting this project.** Read this whole file before writing code. It is the spec.
> Where it is silent, **ask the owner instead of inventing** product rules (money, dates, categories).
> **Start with §0 (setup, step by step)**, then build in the phases of §13, verifying each one.
> Keep this file updated: when a decision is made, write it here and add a line to §16.
>
> **This is a sister app of TracKar** — an offline Expo app by the same owner that tracks shifts and
> income. It must look, feel and behave like TracKar (same themes, fonts, components, motion, interaction
> patterns); only the *job* differs: TracKar tracks work, TangTu tracks money. **Don't re-invent TracKar's
> pieces: copy them from its folder (§0 step 4) and adapt.** If this brief and TracKar's code disagree on
> a design detail, TracKar's code wins; ask if unsure.
>
> **Since 0.5.0 TangTu is online** (owner, 2026-11-26): its data lives in the user's **own Supabase project**
> (§0.4, §3, §11), while TracKar stays offline. The look, feel and interaction patterns are still TracKar's;
> the data layer is not. Where this file still describes the offline app, the online rules win.

---

## 0. Start here — project identity and setup

### 0.1 Identity (change only this table to rename the app)
| | Value |
|---|---|
| App name (shown on the phone) | **TangTu** |
| Full name (shown under the name: splash, About, store listing) | **Tanggal Tua** |
| Tagline (splash) | **"Selamat Datang di Tanggal Tua"** (Indonesian) · **"Welcome to Tanggal Tua"** (English) — since 0.6.5 |
| Project folder | `E:\Development\TangTu` |
| Expo `slug` / URL `scheme` | `tangtu` / `tangtu` |
| Android package | `com.tangtu.app` |
| Expo account (`owner` in app.json) | `daveherlambang` (same as TracKar) |
| First version | `0.1.0` while building; **`1.0.0`** for the first APK given to a user |

*TangTu* is short for **tanggal tua** — Indonesian for the last days before payday, when the wallet is
thin. Playful and self-aware, aimed at a young (Gen Z) audience. Name availability on Google Play and as a
trademark has **not** been checked — the owner does that before the first public release.

**Languages:** the app speaks **English and Bahasa Indonesia** from the first version (§6.5). The name,
full name are Indonesian **brand lines** and stay the same in both languages; the tagline has an English version
since 0.6.5 (owner, 2026-11-29), with "Tanggal Tua" never translated in it.

### 0.2 Where things are
- **This brief:** `E:\Development\` (the owner's main development folder).
- **TracKar (the source to copy from):** `E:\Development\TracKar` — **read-only for you.** Never edit,
  install packages in, run git in, or build TracKar. Only read and copy from it.
- **The new project:** `E:\Development\TangTu` (created in step 1).
- Useful TracKar reading before you start: `E:\Development\TracKar\docs\SPEC.md` §9 (design system) and
  §10 (data, backup), and the comments in every file you copy — they explain hard-won fixes.

### 0.3 Setup, step by step (do them in order; verify before moving on)

*History: how the project was created for 0.1.0, as an offline app. To run your own copy today, see §0.4.*

**Step 1 — Create the project.** Check the current Expo docs first (`https://docs.expo.dev/llms.txt`,
"create a project"); templates and flags change between SDKs.
```powershell
cd E:\Development
npx create-expo-app@latest TangTu
cd TangTu
```
The default template is Expo Router + TypeScript. If it has a `reset-project` script, run it and delete
the example folder it creates. **Routes must live in `src/app/`** (like TracKar); if the template put them
in `app/`, move them and confirm Expo Router still finds them. Delete example components/assets you won't use.

**Step 2 — Identity and config (`app.json`).** From §0.1: `name`, `slug`, `scheme`, `owner`,
`android.package`, `ios.bundleIdentifier` (same as the package), `version` `0.1.0`, `orientation`
`portrait`, `userInterfaceStyle` `automatic`, `experiments.typedRoutes: true`. Copy TracKar's
`android.blockedPermissions` (`SYSTEM_ALERT_WINDOW`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`).
Plugins: `expo-router`, `expo-sqlite`, `expo-font`, `expo-sharing`, `expo-splash-screen` (background
`#FCF6F9`). **No `expo-notifications`** (TangTu sends no OS notifications). **App icon: later** — keep the
template's placeholder icon and splash image until the owner provides artwork (§6.4); don't design one.

**Step 3 — Install packages** (always through `npx expo install` so versions match the SDK):
```powershell
npx expo install expo-localization expo-sqlite expo-font @expo-google-fonts/nunito expo-haptics expo-file-system expo-sharing expo-document-picker expo-splash-screen expo-constants expo-status-bar expo-dev-client react-native-reanimated react-native-worklets react-native-gesture-handler react-native-keyboard-controller react-native-svg react-native-safe-area-context react-native-screens @expo/vector-icons zustand nativewind
npm install -D tailwindcss@^3.4.17
```
(NativeWind 4 needs Tailwind 3 — check NativeWind's install guide for the current pairing.) Skip any
package the template already has.

**Step 4 — Copy TracKar's building blocks.** Copy these from `E:\Development\TracKar` into the same
relative paths in `E:\Development\TangTu` (create folders as needed), e.g.
```powershell
$T = 'E:\Development\TracKar'; $K = 'E:\Development\TangTu'
foreach ($f in @('babel.config.js','metro.config.js','tailwind.config.js','global.css','eslint.config.js','nativewind-env.d.ts','eas.json')) { Copy-Item "$T\$f" "$K\$f" -Force }
New-Item -ItemType Directory -Force "$K\src\theme","$K\src\components","$K\src\hooks","$K\src\utils","$K\src\store","$K\src\services","$K\src\db","$K\src\dev" | Out-Null
Copy-Item "$T\src\theme\*" "$K\src\theme\"
# …then the component / hook / util / store / service files listed below, one by one.
```
| Copy as-is | Files |
|---|---|
| Components | `Touchable`, `AppText`, `Icon`, `Card`, `Button`, `TextField`, `CurrencyField`, `FormField`, `SegmentedControl`, `BottomSheet`, `PopoverMenu`, `SwipeActions`, `ToastHost`, `MonthSwitcher`, `MonthPickerSheet`, `DatePickerSheet`, `CalendarGrid`, `DayStrip`, `ProgressBar`, `LoadingCards` (0.14.1), `IconButton` and `DetailsPill` (0.14.2), `SortableList`, `SortableGrid`, `ThemeSwatch`, `ThemedSplash`, `AmountText`, `AmountsToggle`, `NotificationBell`, `ShareBadge` (0.11.0), `DevToolsGear` (all in `src/components/`, `.tsx`) |
| Hooks | `src/hooks/useDbQuery.ts`, `useHideOnScroll.ts`, `useNow.ts`, `useAmounts.ts` |
| Utils / store | `src/utils/format.ts`, `haptics.ts`, `sanitizePrefs.ts`; `src/store/useAppStore.ts`, `useToastStore.ts`; `src/db/errors.ts` |

| Copy, then adapt (keep the structure, replace the TracKar domain) | What to change |
|---|---|
| `src/theme/themes.ts` | Drop the `JobType` import and the `taskCard` / `chip` maps; add the category **tints** (§7.1) per theme. Keep every other token value exactly. |
| `src/theme/ThemeProvider.tsx` | Nothing, unless the store's field names change. |
| `src/utils/format.ts` | Keep money (`formatRupiah`, `maskRupiah`, `formatThousands`, `parseDigits`) and date helpers (`localeDate`, `localeDateTime`, `formatAgo`, `formatBackupAge`, three-letter months). Replace the fixed 26th period with a **start-day parameter** (§3). Replace `localeDate`'s Intl call with **month/weekday tables per language** (§6.5). Delete shift/task helpers (`isShiftInProgress`, `isJobOverdue`, …). |
| `src/store/useAppStore.ts` | Keep the pattern (persist to `expo-sqlite/kv-store`, `partialize`, versioned `migrate`, `dataVersion`, in-memory `amountsVisible`). Preferences: `defaultTheme`, `language` (`system` \| `en` \| `id`), `periodStartDay`, `devToolsHidden`. Device markers: `notificationsSeenAt`, `lastAnnouncedVersion`, `lastRecapPeriod`, `lastBackupAt`. |
| `src/db/database.ts` | Keep the migration runner (`PRAGMA user_version`, append-only list) and `resetDatabase`; new migrations for §3's tables. |
| `src/services/backup.ts` | Keep validation, safety copy, undo restore and the share flow; table list → `Categories`, `Transactions` (+ `Budgets` later). |
| `src/components/EarningsTrend.tsx` | → `SpendTrend.tsx`: same rules, fed by "spent per period" (§9.2). |
| `src/app/_layout.tsx` | Use as the pattern for the root layout: `global.css` import, Nunito `useFonts`, `GestureHandlerRootView` → `KeyboardProvider` → `SQLiteProvider` (`onInit` = migrations, `useSuspense`) → `ThemeProvider`, `ToastHost`, `ThemedSplash`, the `__DEV__`-guarded `require` of `DevToolsGear`, `useHideAmountsInBackground`. Drop TracKar's notes prewarm, shift hooks and activity hooks. |
| `src/dev/mockData.ts` | Rewrite for transactions (§12), keeping its rules: dev-only, deterministic, replaces everything. |
| `AGENTS.md`, `docs/SPEC.md`, `CHANGELOG.md` | Write TangTu's own (step 7); use TracKar's as the template for structure and rules. |

**Do not copy:** notes editor (`dom/`, TipTap, `NoteEditorPrewarm`), shift reminders, auto-finish,
task/checklist code, `PinIcon`, `DoneStamp`, `RateSheet`, `RepeatSheet`, `TaskCard`, TracKar's assets.

After copying, run `npx tsc --noEmit` and fix imports until it's clean; remove anything that still
references jobs, shifts, notes or TracKar.

**Step 5 — EAS.** The owner logs in (`npx eas-cli@latest login`); then `npx eas-cli@latest init` to create
the project id. Keep TracKar's `eas.json` profiles (`development`, `preview` APK with `autoIncrement`,
`production`). Generate the lockfile with npm 10 (§2) and check it.

**Step 6 — Verify the skeleton.** `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor` all green; the app
starts and shows a themed empty Home with the splash greeting. Because `expo-dev-client` is installed,
`npx expo start` opens in dev-client mode; for Expo Go on the owner's iPhone use `npx expo start --go`.

**Step 7 — Project docs.** `docs/SPEC.md` (this brief, kept current), `AGENTS.md` (the rules: read the spec
first, non-goals, versioning, Touchable only, no push without asking, release checklist — modelled on
TracKar's), `CHANGELOG.md`.

**Step 8 — Git.** `create-expo-app` usually initialises git; make the first commit "Initialize TangTu".
The owner creates the remote repository (`https://github.com/DaveHerlambang/TangTu`). Branches, tags and
commit messages follow §10.3. **Never push without being asked.**

### 0.4 Running your own TangTu (since 0.5.0)

TangTu has **no shared server**: everyone who uses it runs their own free Supabase project, and only the
people they add can sign in (owner, 2026-11-26). The README carries these steps in plain words.

1. **Create a Supabase project** (the free plan is enough: 500 MB database). Free projects are **paused after
   a week without use**; the app can't reach the data until the project is resumed in the dashboard (§5).
2. **Apply the schema** in `supabase/migrations/` with the Supabase CLI (`supabase init` once, `supabase login`,
   `supabase link`, then `supabase db push`; check the CLI docs for the current flags). Never change the schema
   in the dashboard's SQL or table editor: it bypasses the migration history and later pushes fail. Git ignores
   everything in `supabase/` but the migrations (the CLI's `config.toml`, the linked project): owner, 2026-11-26.
   **The owner's projects use Supabase's GitHub integration instead of the CLI** (owner, 2026-11-26): Project
   Settings → Integrations → GitHub, working directory `.`, "Deploy to production" on, "Automatic branching" off
   (preview branches are a paid feature and not needed). A push to the project's production branch applies the
   migrations not applied yet. One project only (§14.15): it follows `release/0.5.0` while 0.5.0 is tested and
   `master` from then on. No `config.toml` in the repo, so the integration never changes the project's auth or
   API settings. **A migration run by hand** (SQL Editor, when the integration doesn't trigger) must also be
   recorded, or the next push or integration run tries to create the tables again and fails:
   `insert into supabase_migrations.schema_migrations (version, name) values ('<timestamp in the file name>', '<name>')`
   (create the schema and table first if they don't exist yet).
3. **Close the door:** Authentication → turn **off** "Allow new users to sign up". Then Authentication →
   Users → **Add user** for each person who may sign in (email + password, "Auto Confirm User" ticked).
4. **Connect the app:** copy `.env.example` to `.env` and fill `EXPO_PUBLIC_SUPABASE_URL` and
   `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the **publishable** key, `sb_publishable_…`). EAS builds take the
   same two from EAS environment variables. **Never the secret key** (`sb_secret_…`): it bypasses row level
   security and must never be in the app, the repo or a build.
5. **Build and sign in:** `npx eas-cli@latest build -p android --profile preview`, install the APK, sign in
   with a user from step 3.
6. **The web app (since 0.6.0; how the owner's iPhone gets TangTu):** import the repository into Vercel (a free
   Hobby project; `vercel.json` in the repo sets the build: `npx expo export --platform web` into `dist`, every
   path served by the app's page — the rewrite points at `/`, since `cleanUrls` turns `/index.html` into a redirect). Add the same two `EXPO_PUBLIC_…` variables in the Vercel project's environment
   variables, production branch `master`. On the iPhone: open the address in Safari → Share → **Add to Home
   Screen**. The web app is the same app (same Supabase project, same accounts); anyone with the address sees
   the sign-in screen and nothing else (sign-up is off, step 3; search engines are told not to index it). The
   publishable key is in the page's JavaScript, as it is in the APK: that is what it is for, row level security
   guards the data.

---

## 1. Product

**One sentence:** a private, beautiful app to record where your money goes, in categories you define
yourself (each with its own icon and colour), with charts that make the month obvious at a glance. The data
lives in the user's own Supabase project (since 0.5.0; before that only on the phone).

**User:** anyone with a phone and a monthly budget — first the owner (on iPhone, through the web app,
phase 9), and anyone who builds the Android APK from the public repository with their own Supabase project
(§0.4). Whoever sets it up follows §0.4 once; the person using it every day is not technical. Opens the app several times a day to log a purchase in seconds, and once in a while to
look at the month. (Unlike TracKar, nothing personal in the copy: no names, no pet names.)

**Principles**
1. **Logging takes under 5 seconds**: tap +, type amount, tap a category, done. Everything else optional.
2. **A category is recognisable without reading** — every category has an icon and a colour (§7).
3. **Charts answer one question each**, clearly: where did it go / is this month worse / which days.
4. **Calm, warm, playful-but-not-childish** (TracKar's tone). Nothing nags or shames.
5. **Private: your data, your server.** Data lives in the user's own Supabase project, readable only by the
   account that wrote it (row level security, §3). No shared server run by anyone else, no public sign-up, no
   analytics, no ads; the app talks to that one project and nothing else. Everything can still be exported
   to a file (§11).
6. **Never lose data.** Append-only migrations, validated backups, all-or-nothing restore, undo for
   destructive actions, and a save that fails keeps what was typed.

**Non-goals (push back if asked):** a shared or hosted service, public sign-up (each person runs their own
project, §0.4), bank or e-wallet integrations, sharing data between accounts, social features,
investments/stocks/crypto, ads, analytics/telemetry, remote push notifications, a native iOS build or the
App Store (iPhone uses the web app), tablet layouts, and — for now — an offline mode (§5). A request that
turns this into a bank app or a social app should be challenged before it is built.

*Changed 2026-11-26 (owner): accounts/login, online data and the web build left the non-goals when TangTu
went online (§14.9–12).*

---

## 2. Platform & stack (TracKar's, plus Supabase)

- **Target:** Android APK (each user builds their own, §0.4) and, since 0.6.0 (phase 9), a **web app
  installable as a PWA** (the owner's iPhone, Home Screen), deployed to Vercel. Native iOS only through Expo Go
  during development.
- **Web (since 0.6.0):** the same code through `react-native-web`, exported as a single-page app
  (`web.output: "single"`). What differs per platform lives in a `.web.ts(x)` twin next to the phone file, with
  the same exports (a test checks it): `src/platform/` (preference storage, the session's `localStorage`, backup
  files), `legacyRepository` (no offline data in a browser), `components/wide/WideHome` (layout E, §4). The web
  build carries no expo-sqlite, expo-file-system, expo-sharing or expo-document-picker. `public/` holds the
  page (`index.html`: manifest, iPhone Home Screen tags, service worker registration), `manifest.webmanifest`,
  the icons and `sw.js`. Dialogs go through `showAlert` (`useDialogStore`): the system dialog on the phone,
  TangTu's own on the web, where React Native's `Alert` does nothing; ESLint refuses `Alert`.
- **Service worker** (`public/sw.js`, hand-written, no Workbox): keeps only the site's own files — pages
  network first (a new deploy shows on the next open), hashed files cache first. Never Supabase: the data is
  always online (§5).
- **Expo** managed workflow with Continuous Native Generation (never hand-edit `android/`/`ios/`),
  **Expo Router** with typed routes, **TypeScript strict**, React 19, New Architecture.
  - TracKar is on **Expo SDK 57**. Use the newest stable SDK at project start and **read the versioned
    docs** (`https://docs.expo.dev/versions/v<major>.0.0/`); never code Expo APIs from memory.
  - Always add packages with `npx expo install <pkg>`; run `npx expo install --fix` before every release.
- **Data (since 0.5.0):** **Supabase** (Postgres + Auth) is the single source of truth, through
  `@supabase/supabase-js`. On the device: Zustand (UI preferences, device markers) persisted to
  `expo-sqlite/kv-store`, and the signed-in session in `expo-sqlite`'s `localStorage` (as in Supabase's Expo
  guide); in the web app both are the browser's `localStorage` (0.6.0). Since 0.9.0 the theme, language, start
  day and "count moves" also follow the account (§11). Set the client up from Supabase's **current** Expo guide (URL polyfill, auth storage,
  `detectSessionInUrl: false`), never from memory.
- **Config:** `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, from `.env` (git-ignored;
  `.env.example` is in the repo) or EAS environment variables. A build without them opens a "not set up yet"
  screen (§4), never a crash.
- **UI:** `react-native-reanimated` 4 (`.get()`/`.set()` on shared values) + `react-native-worklets`,
  `react-native-gesture-handler`, `react-native-keyboard-controller` (all keyboard handling),
  `react-native-svg`, `@expo/vector-icons` (**Ionicons only**, except the service logos of §7.5), `@expo-google-fonts/nunito`, `expo-haptics`,
  NativeWind + themed `StyleSheet`.
- **Backup:** `expo-file-system`, `expo-sharing`, `expo-document-picker` on the phone; the browser's share
  sheet or a download, its file chooser and IndexedDB on the web (0.6.0, §11).
- **Bill pictures (0.12.0, §4):** `react-native-view-shot` (captures a view as a PNG; native module, so a new build)
  and, for the web build, its optional peer `html2canvas-pro`; shared with `expo-sharing` or the Web Share API.
- **Optional, only if a feature needs it:** `expo-local-authentication` (app lock).
- **Build:** EAS — `development` (dev client), `preview` (APK, `autoIncrement` versionCode; the one installed
  on phones), `production` (AAB); `appVersionSource: "remote"`.
  - EAS installs with **npm 10**: generate the lockfile with `npx --yes npm@10.9.8 install --package-lock-only`
    and check with `npx --yes npm@10.9.8 ci --dry-run --include=dev` (an npm 11 lockfile breaks EAS `npm ci`).
    `expo install --fix` writes with npm 11, so re-sync after it.
- **Own identity** (§0.1): its own package name and signing key; it must never replace TracKar on a phone.
  Download a copy of the keystore (`npx eas-cli credentials`).

---

## 3. Domain model

All money is **integer rupiah** (no floats, no cents). All timestamps are **ISO-8601 UTC strings** in the
app (lexical order = chronological); "today", periods and display use **device local time**. Postgres keeps
them as `timestamptz`; repositories turn what Supabase returns (`…+00:00`) back into `toISOString()` form on
read, so the rule holds everywhere.

### Tables (Supabase Postgres since 0.5.0; migrations in `supabase/migrations/`, append-only)

*Before 0.5.0 these were SQLite tables on the phone (`PRAGMA user_version`); that data moves online through a
backup (§11). Column names stay as they were. Since 0.5.0 every `id` (and `category_id`) is a **UUID** made by
the database (`gen_random_uuid()`, owner 2026-11-26): it says nothing about how many rows anyone has, can't be
guessed, and a later offline or web version can make ids itself. It is a default, not a generated column, so
Undo can put a row back with its own id. Every table also has `user_id uuid not null default auth.uid()
references auth.users`. A restore gives rows new ids and keeps every reference (§11), so one account's backup
can go into another while the first still has its rows. Ties in an order fall back on `created_at`, then `id`.*
| Table | Columns (essentials) | Notes |
|---|---|---|
| `Categories` | `id`, `name` (NULL for an untouched template category), `template_key` (categories made from a §7.3 template, e.g. `food`; NULL otherwise), `kind` (`EXPENSE` \| `INCOME`), `icon` (Ionicons name from §7.2), `tint` (key from §7.1), `position`, `archived_at` (NULL = active), `created_at` | User-defined. Active names unique per kind. |
| `Transactions` | `id`, `kind` (`EXPENSE` \| `INCOME`), `amount` (INTEGER > 0), `category_id` → Categories, `wallet_id` → Wallets (since 0.7.0), `note`, `occurred_at`, `created_at`, `updated_at`, `share_member_id` → ShareMembers and `share_months` (1–600) (since 0.11.0: a member's payment and how many of their months it settles; both NULL otherwise), `bill_id` → Bills and `bill_due` (a day, `YYYY-MM-DD`) (since 0.14.0: a bill's payment and the due day it pays; both NULL otherwise) | Sign comes from `kind`, never a negative amount. A transaction saved without a wallet (an app older than 0.7.0) goes to the main wallet (a trigger). Only an income can be a share payment and only an expense a bill payment; a share payment keeps its member from being deleted (`on delete restrict`); deleting a bill leaves its payments as ordinary expenses (`set null`). |
| `Wallets` *(0.7.0)* | `id`, `name` (NULL only for the main wallet while not renamed: shown as "Main wallet" / "Dompet utama"), `is_main`, `icon` (§7.2), `tint` (§7.1), `position`, `start_balance` (INTEGER ≥ 0), `balance_since` (NULL until the starting balance is set), `archived_at`, `created_at` | Exactly one main wallet per account, never archived; made for every account that has data, and by the app (`ensure_main_wallet()`) on first open. Active names unique per account. |
| `Moves` *(0.7.0)* | `id`, `from_wallet_id`, `to_wallet_id` → Wallets (different), `amount` (INTEGER > 0), `note`, `occurred_at`, `created_at`, `updated_at` | Money moved between two of the account's own wallets. Neither spending nor income (§5). |
| `Shares` *(0.11.0)* | `id`, `name` (1–60), `logo` (a key of `src/brands/logos.ts`, or NULL: the first letter), `billing_day` (1–31), `price` (INTEGER > 0, ≤ 15 digits), `slots` (1–50), `wallet_id` → Wallets and `category_id` → Categories (INCOME only), both NULL when that row is deleted, `ended_at` (NULL = running), `created_at` | A shared subscription (§4, "Patungan"). Its own charge is not recorded here. |
| `ShareMembers` *(0.11.0)* | `id`, `share_id` → Shares (cascade), `name` (1–40), `start_month` and `end_month` (`YYYY-MM`; end NULL = still in, never before the start), `position`, `created_at` | A name, not an account. |
| `ShareAmounts` *(0.11.0)* | `member_id` → ShareMembers (cascade), `from_month` (`YYYY-MM`), `amount` (INTEGER > 0, ≤ 15 digits); key (`member_id`, `from_month`) | What the member pays from that month on, until the next row. |
| `Bills` *(0.14.0)* | `id`, `share_id` → Shares (unique, cascade; NULL for a bill of its own), `name` (1–60), `logo` (as on Shares), `amount` (INTEGER > 0, ≤ 15 digits), `frequency` (`weekly` \| `biweekly` \| `monthly` \| `yearly`), `first_due` (a day, `YYYY-MM-DD`), `wallet_id` → Wallets and `category_id` → Categories (EXPENSE only), both optional and NULL when that row is deleted, `ended_at` (NULL = running), `created_at` | A bill (§4, "Tagihan"). A bill of its own has name, amount and frequency; a shared subscription's bill has none of them (and no `ended_at`): it takes the share's name, logo, price, billing day and end, and is due monthly. Due days are never stored. |
| `Backups` *(0.13.0)* | `id`, `kind` (`manual` \| `auto` \| `before_restore`), `created_at`, `app_version`, `schema_version`, `summary` (counts by kind of row, JSON), `size_bytes`, `data` (the whole backup, the same JSON as a file: `app = 'TangTu'`) | Backups kept in the account's own database (§11). Never changed (no update policy); removed after 60 days by `save_backup`. Not touched by a restore. |
| `Budgets` *(phase 7)* | `id`, `category_id`, `amount`, `from_period` | Applies from that period onward (like TracKar's salary history). |
| `Activity` | `id`, `kind`, `params` (JSON), `ref_type`, `ref_id`, `dedupe_key`, `created_at` — in-app message history (§8.7) | Stores *what happened*, not sentences: text is rendered in the current language. Not backed up; cleared on restore. Online since 0.5.0 with `dedupe_key` unique per account, so two devices never write the same message twice. |

**Security and integrity (in the migrations, not only in the app)**
- **Row level security on every table.** Policies `to authenticated` with `(select auth.uid()) = user_id` for
  select, insert, update and delete; nothing for `anon`; `user_id` indexed. One account never sees or
  changes another's rows — this is the only thing between the data and anyone holding the publishable key.
- The schema enforces what the app assumes: `kind` in (`EXPENSE`, `INCOME`), `amount > 0`, active category
  names unique per account and kind, and a transaction's category belongs to the same account and kind.
- **Restore is one database function** (`replace_all_data`, security invoker): all of the account's rows are
  replaced in one transaction, or nothing changes (§11).
- **A backup is saved in one call** (`save_backup`, 0.13.0, security invoker): the new backup goes in and the
  account's backups older than the days kept (60) go out, in one transaction.
- **A shared subscription is saved in one call** (`put_share`, 0.11.0, security invoker): the share, its members
  (kept by id; the ones not listed are removed) and every amount, or nothing. Undo uses the same call with the old
  rows and their ids. Since 0.14.0 a fourth argument (`p_bill`) also sets or removes the share's bill (§4, "Tagihan");
  the three-argument call leaves it alone.

**Rules**
- **A used category is never hard-deleted.** "Delete" on a category with transactions = **archive** (gone
  from pickers, still itself in history and charts, can be restored). An unused one may be deleted
  (confirm + Undo).
- **Changing a category's icon or tint changes it everywhere, including history** (it's identity, not a
  per-transaction snapshot).
- **A wallet with transactions or moves is never hard-deleted** (0.7.0): it is archived (gone from the switcher and
  the pickers, still itself in history, can be restored). An unused one may be deleted (confirm + Undo). The main
  wallet can be renamed but not archived or deleted.
- **A wallet's balance** (0.7.0) = starting balance + income − expenses − moves out + moves in, counting only what
  happened from `balance_since` on (the "counted from" day: the starting balance is what was in it that day).
  IDR only, like every total. Computed by the database (`wallet_balances()`), the same for every screen.
- **Totals for a period:** spent = Σ EXPENSE; income = Σ INCOME; **left = income − spent − bills not paid yet**
  (the bills since 0.14.0, owner 2026-12-15: every due day of the period without a payment, late ones included; a
  period that is over counts none, its "left" is what happened; with one wallet shown, only that wallet's bills, a
  bill without a wallet counting for the main wallet; `billsStillDue` in `src/utils/bills.ts`, then `withBills`). One
  function computes these and every screen uses it (Home, charts and category screens must never disagree). Since
  0.5.0 it runs in TypeScript over the rows fetched for the range, not as separate sums per screen. Since 0.7.0
  the totals are the shown wallet's (or all wallets'), and moves stay out of them unless "Count moves" is on (§5).
- **What a member owes is never stored** (0.11.0, §4): it is worked out from the start month, the billing day, the
  amount history and the months their payments settled (`src/utils/shares.ts`, pure and tested). Deleting a payment
  in the ledger opens its months again. A member with payments is not deleted but leaves after their last month; a
  share with payments is ended, not deleted. Shares are promises, not money that moved: they are not in any total
  and not in the "everything stays exact" sum below; their payments are ordinary income.
- **When a bill is due is never stored** (0.14.0, §4): `src/utils/bills.ts` (pure, tested) works it out from the
  first due day. Weekly and every 2 weeks: every 7 / 14 days from it. Monthly: on its day of the month, **in a
  shorter month on the month's last day** (owner 2026-12-15: a bill on the 31st is due 28/29 Feb, 30 Apr); a shared
  subscription's bill on the share's billing day. Yearly: the same day and month (29 Feb → 28 Feb in other years).
  Nothing before the first day or after the day it ended. A due day is paid when a transaction names the bill and that
  day; deleting the transaction opens the day again. Bills, like shares, are promises: not in any total but "left"
  (above) and not in the "everything stays exact" sum; their payments are ordinary expenses.
- Money format: `Rp 1.250.000` (dot thousands, TracKar's hand-rolled formatter), negatives `-Rp 15.000`.
- **An amount has up to 15 digits** (0.8.0, owner: "we can't assume how rich someone is"; 12 before, a TracKar
  leftover): Rp 999.999.999.999.999. The database holds `bigint` (19 digits).
- **Everything the account holds stays exact** (0.8.0): the app adds money up in JavaScript numbers, exact only up to
  2^53 − 1 = Rp 9.007.199.254.740.991. Every transaction, move and starting balance together must stay at or under
  it, so no total, balance or chart is ever off by a rupiah. A save that would pass it is refused calmly
  (`money.tooLarge`, "Nothing was saved"); an edit counts only the difference. The sum comes from
  `account_money_total()` (exact, as text); a database without that migration skips the check rather than block
  every save. A backup over the limit is refused (`backup.tooLarge`).

### Periods
- A **period** is a month that starts on a **user-chosen start day** (default **1**; many people use
  payday, e.g. the 25th). Start day 25 → "October" = 25 Sep – 24 Oct. Key = the month it **ends** in
  (`"2026-10"`, TracKar's convention). Start days 29–31 clamp to the month's last day.
- **"Last day of the month"** (0.7.3, owner: for pay on the last day of each month) is start day **31**, shown by
  that name: no month has more than 31 days, so 31 always lands on the final day. 31 Oct starts
  November (31 Oct – 29 Nov) and 30 Nov starts December (30 Nov – 30 Dec); February starts on the 28th (29th in a
  leap year). Stored as 31, so nothing in a backup or in the preferences changed.
- **The start-day setting explains itself with real dates** (0.7.3, owner: make it clearer). The sheet: one short
  line ("Pick your payday. Your history is regrouped right away; nothing is changed or lost."), the grid of 1–31
  (31 and the "Last day of the month" button are the same choice; the grid stopped at 30 before 0.15.0, and the owner
  took 30 for the end of the month: the same in November, a day early in December), a small note that 30 is always the
  30th and 31 is the end of the month, and a "Last day of the month" button whose second line lists the start days in the
  theme's primary text colour ("Starts 30 Nov, 31 Dec, 31 Jan, 28 Feb…", counted from today). The Settings row shows
  the period the choice gives, in the same colour: "This period: 30 Nov – 30 Dec" ("This month: …" for day 1); its
  value reads "Day 25" or "Last day".
- Changing the start day re-buckets history (a view setting, nothing stored per period); the setting says so.
- UI says **"month" / "bulan"** when the start day is 1, **"period" / "periode"** otherwise.
- Test period maths for start days 1, 25 and 31, including Dec → Jan and February.

---

## 4. Screens & navigation (Expo Router; routes in `src/app/` only)

Four tabs (since 0.14.0): **Home**, **Patungan** (English "Shared"; shared subscriptions, below), **Tagihan**
(English "Bills"; the bill calendar, below) and **Charts**. TracKar has two (Dashboard + Notes); Patungan (owner
2026-12-13) and Tagihan (owner 2026-12-15) are TangTu's own. Bell and Settings buttons
top-right on Home (TracKar's dashboard header).

**Wide web windows (since 0.6.0, §13.9):** from **960 px** wide the web app shows the tabs as a rail on the left,
Home as layout E (below), and every other screen as a centred column 760 px wide. Narrower windows (the iPhone)
and the phone app keep the phone layout. Home sits under every screen, also one opened straight from an address,
so there is always a Back button (the Home Screen app on iPhone has no browser Back). Sheets (the period, a day,
theme, language…) open as a dialog 440 px wide in the middle of the window (0.6.2, owner: a sheet the width of the
screen looked stretched).

| Route | Screen |
|---|---|
| `(tabs)/index` | **Home**: `‹ October ›` period switcher, summary card, budgets row (phase 7), transactions grouped by day, FAB `+` |
| `(tabs)/shares` | Since 0.11.0. **Patungan / Shared**: the shared subscriptions with who still owes (below) |
| `(tabs)/bills` | Since 0.14.0. **Tagihan / Bills**: the bill calendar for the chosen period (below) |
| `(tabs)/charts` | **Charts**: §9's three charts for the chosen period |
| `transaction/new`, `transaction/[id]` | Add / edit (below) |
| `categories` | Manage: Expense / Income segmented, tap a row to edit (name, icon, tint), add, archive/restore. **Reorder** is a mode of its own (0.10.0, owner's option B): "Reorder" at the top right turns the list into a grid of tiles (4 per row); hold a tile a moment and drag it, each drop saved at once; tapping opens nothing in the mode; **Done** ends it with a toast "Order saved" + Undo for the whole round (Android's Back ends it too). Outside the mode nothing can be dragged, so a scroll never moves a category. The form's grid keeps its own order (most-used first, step 3 below) |
| `wallets` | Since 0.7.0. Manage wallets: the active ones with their starting balance (tap to edit), Add wallet, the archived ones with Restore, and the **Count moves** switch (§5). **Order** (0.10.0, owner's option A): with two wallets or more besides the main one, each carries a grip (≡, 44 px) on the right that drags at once, no hold; a drop is saved and offers Undo ("Order saved"). The main wallet always stays first (a lock in the grip's place). Screen readers move a wallet with the adjust actions, the web's keyboard with ↑/↓ on the focused grip. Every wallet list (the switcher's sheet, the form's wallet sheet, the web's panel) follows this order |
| `wallet/edit` | Since 0.7.0. Add / edit a wallet: name, **starting balance** (required; 0 is fine) and the day it is counted from, icon, tint; Archive (used) or Delete (unused); the main wallet only says it can't be archived |
| `move/[id]` | Since 0.7.0. Edit or delete a move (the add screen's Move form) |
| `share/[id]` | Since 0.11.0. One shared subscription: its figures, each member's dues, **Paid** |
| `share/edit` | Since 0.11.0. Add / edit a shared subscription and its members (a modal); End or Delete |
| `bill/edit` | Since 0.14.0. Add / edit a bill of its own (a modal); End or Delete. A shared subscription's bill opens the share instead |
| `category/[id]` | One category: total for the period, its trend, its transactions |
| `day/[date]` | One day's transactions (opened from the daily chart) |
| `notifications` | The bell's history (§8.7) |
| `settings` | Theme, language (§6.5), period start day, categories, wallets (0.7.0), **Backup** (since 0.13.0 one row, "Last: 2 days ago · automatic every 14 days", opening `backups`), undo restore, What's new, **account** (since 0.5.0: "Signed in as …", Sign out) |
| `backups` | Since 0.13.0. The backups in the Database and JSON files (§11, the owner's option B) |
| `backup/restore` | Since 0.13.0. **Check first**: the review before a restore, of a saved backup (`id`) or a picked file (`source=file`) (§11) |
| `sign-in` | Since 0.5.0. Email + password, shown whenever no one is signed in. No "sign up" (accounts are made in the dashboard, §0.4) and no password reset in the app (§14.13). A build without Supabase settings shows here that the app isn't set up yet, pointing to the README. "Remember me" = the email of the last successful sign-in is filled in (owner, 2026-11-26; a device marker, kept on sign-out, never the password, never in a backup). The session itself always stays until Sign out. |
| `whats-new` | User-facing release notes (TracKar's page and version picker) |

### Wallets (0.7.0, owner 2026-11-29)
- An account can have several **wallets** (a bank account, savings, cash, an e-wallet). The name is **Wallet /
  Dompet**; "Account / Akun" stays the sign-in.
- **The app opens on the main wallet.** The **wallet switcher** is a pill (badge · name · chevron, 44 px high): on
  Home it is the first thing in the summary card, next to the balance it owns; on Charts it sits under the period
  header (0.7.1, owner's option B: in 0.7.0 it was a small line above the period, too small to notice, and making
  it bigger there would have pushed the period aside). The period header stays as before 0.7.0 ("TangTu" /
  "Charts" over the period). The pill opens a sheet with a **vertical list** (no sideways chips) — each wallet with
  its balance, the shown one ticked (main first, then the order set in Manage wallets, 0.10.0), **All wallets** at the bottom, then Add wallet and Manage wallets. The choice
  lasts while the app is open; Home, Charts, a category, a day and search follow it.
- **All wallets** adds them up; its rows name their wallet; a move shows as "A → B" (muted, no sign).
- A wallet whose starting balance isn't set yet shows a calm card on Home: "Set your starting balance"
  → the editor. Until then its balance counts from nothing.

### Shared subscriptions — "Patungan" (0.11.0, owner 2026-12-13)
*Owner's case:* Spotify Premium Family (Rp 105.000 a month, 6 slots) and YouTube Premium Family are paid on the
owner's credit card; family members pay the owner back every month, one of them for 2 slots. TangTu keeps track of
what each of them owes and records their payments. Members are **names only**, not accounts: TangTu shares nothing
with them by itself (§1 non-goals stay); since 0.12.0 the owner can **send a bill picture** through the share sheet (below). English calls it **Shared** ("Shared subscriptions"); Indonesian **Patungan**.
- **A shared subscription** has: a name, a **service logo** (§7.5) or the name's first letter on a tint picked from
  the name, the **price a month**, the **slots** (people the plan is for, the owner included), a **billing day**
  (1–31; in a shorter month its last day), the **wallet** (the main wallet when none is set) and the **income
  category** a payment goes into, and its members. The subscription's own charge is **not** recorded by this
  feature (it is on the credit card, logged as usual).
- **Picking the service (owner's option 1 of three on the design canvas):** the name is typed; the badge in the
  field follows as you type — the first letter, then the service's logo once the name says it (a whole word, any
  case: "spotify premium family" → Spotify; "yt" → YouTube). Matching services are offered as chips to finish the
  name. "Use the first letter instead" keeps the letter even when the name matches. No row of logos to choose from:
  no order would be fair, and "Other" felt second class.
- **A member** has a name, a **monthly amount** (integer rupiah, > 0) and the **month they start**. The editor
  suggests price ÷ slots, rounded down (Rp 105.000 / 6 = Rp 17.500; Rp 100.000 / 6 = Rp 16.666), as a new member's
  amount, and the owner sets each one by hand (e.g. 2 slots = Rp 35.000); the remainder is the owner's part ("Your
  part"). **"Billing starts"** (since 0.11.1, owner: someone who starts using TangTu has members who already owe, e.g.
  two months): each member card has a labelled row that opens a list of months, newest first: the next bill (nothing
  owed yet, the default for a new member), then this month and back through the last 24, each with how many months it
  makes unpaid ("Nov 2026 · 2 months unpaid"). From that month on every month counts as owed until paid. It can be
  changed on an existing member **as long as they have no payments** (the payments are counted from the first
  month); with payments it is shown as fixed. A member who left can't start after their last month. A changed amount
  counts from the member's next bill; months already billed keep what they cost then (a new row in `ShareAmounts`).
- **Dues grow on their own:** on each billing day (the day itself counts) every member owes one more month, from their
  start month through their end month; once the subscription is ended, nothing after its end. Calmly, never in red:
  "Not paid since 12 Oct · 3 months · Rp 52.500", "Paid up to 12 Dec", "First bill 12 Jan 2027".
- **Paid:** a button on a member who owes. The sheet settles every month owed by default; − / + lower it to fewer
  whole months, oldest first ("Oct – Dec 2026"; no free amount). The wallet and the income category are changeable
  in the same sheet (lists that open in place, no second sheet), defaulting to the subscription's; the choice
  becomes its default. Saving creates **one income transaction**: amount = those months' total, today's date, note
  "Spotify Premium Family · Budi · Oct – Dec 2026", linked to the member (`share_member_id`, `share_months`), with
  Undo (§5). Deleting that transaction in the ledger opens those months again; turning it into an expense does too.
- **Removing a member** in the editor: without payments they are removed; with payments they **leave after their
  last month** (billed or paid ahead) and stay in the history, with a way to keep them until saved.
- **Deleting a subscription:** without any payment it can be deleted (confirm + Undo, same ids). With payments it
  is **ended** instead ("End shared subscription": nothing billed after today, payments stay; Undo, and "Start
  again" on its screen).
- **The bell mentions unpaid members** (owner 2026-12-13), in the app only: no OS notifications, §1. Once a billing
  day has come with someone unpaid, one message per subscription per billed month (`share:<id>:<YYYY-MM>`):
  "Spotify Premium Family · bill 12 Dec" / "Not paid yet: Budi (3 months), Sari (1 month)"; tapping it opens the
  subscription. Nothing when everyone paid, nothing for an ended one (§8.7).
- **Where it lives (owner 2026-12-13, chosen from three playable prototypes):** its own **third tab**, between Home
  and Charts (on wide web, the second item of the side rail; the list is a centred column like Charts). The tab lists
  the running subscriptions — badge, name, "Bill on day 12 · 5 members", what is still to collect and chips of who
  owes ("Budi · 3 months") — with the total still to collect on top, ended ones below. Amounts are not hidden by the
  eye here, like the lists and charts (§8.6). A subscription opens `share/[id]`: the badge and its price, billing day
  and slots; tiles **Still to collect · Members pay · Your part** (members paying more than the price is a calm line,
  never a minus); the members with their dues and **Paid**. An **Edit** pill (pencil and label) at the right of the name opens `share/edit` (in the
  header until 0.12.0; see below).
- **Backups** carry the shares (§11, `schemaVersion` 6); older backups restore with none.
- **Send the bill as a picture (0.12.0, owner 2026-12-13): two entry points.** (1) **To the group:** a soft **Send the bill to
  the group** button at the bottom of the totals card on `share/[id]` (shown when it has members). Not a header icon:
  on iOS 26+ the header groups its items in a grey glass capsule, which the owner didn't like (2026-12-13); for the same
  reason Edit moved from the header to a labelled pill beside the name, so this screen has no header items. (2) **To one member:** a share button on each member row. Both
  open `share/card` (modal; params `id`, optional `member`), which shows the card as it will be sent, a line saying it
  goes to the app the user picks, and **Share picture**. The picture is made as soon as the card is on screen (Safari
  only opens its share sheet straight after a tap), then the phone's share sheet, or the browser's where it can share
  files, else a download. WhatsApp is picked there; there is no WhatsApp link (a link can carry text only). Nothing is
  stored and nothing leaves the device except through the share sheet.
  - **The look is fixed (owner's option C of six mockups), not the app's theme:** it is a picture for other people.
    A **band** in the service's colour, darkened only until white text reads (4.5:1); without a logo, the ink of the
    tint the name picks. The logo sits on a near-black tile (white for a logo too dark for it; the logo is never
    recoloured, §7.5); without a logo the first letter on white. Body white with the Light theme's text colours;
    Nunito at fixed sizes (not scaled by the phone's font size). A **"TangTu"** footer (owner), no tagline. No bank or
    e-wallet account on it (owner: not needed). Card width 360 pt, narrower on a small phone; captured at the screen's
    pixel density.
  - **Group card:** the month of the latest bill (a pill), the name, "{price} a month · billed on day {day}", **Still to
    collect** with the total, then a Name / Months / Amount table with **every member** still in, and anyone who left
    but still owes (owner: show everyone, in calm words): "Oct – Dec 2026 · Rp 112.500", "Up to Dec 2026 · Paid", or
    "From Jan 2027" before a first bill. Never red. Footer: "{amount} per person a month" when all pay the same, else
    "As of {date}".
  - **Member card:** "For {name}", "{n} months · Oct – Dec 2026" and the total (or "Paid up to …" and "All paid", or
    "First bill …" and their amount); their last five billed months as ticks (paid) and open rings (not yet, never
    red), "Paid: Aug, Sep · Not yet: Oct, Nov, Dec", "{amount} a month", the next bill, "As of {date}".

### Bills — "Tagihan" (0.14.0, owner 2026-12-15)
*Owner's case:* keep track of every bill there is (rent, internet, streaming…) and when each is due, on a calendar,
in TangTu's style. Owner's answers: a bill can become a transaction; weekly, every 2 weeks, monthly and yearly; the
calendar follows the user's period; unpaid bills lower "left"; a shared subscription can be shown as a recurring
bill. Of three designs on a canvas the owner chose **option A** (a full calendar with the services' logos, "+N" at the
logo's top right when a day has more), then asked for the day number **top left**, not centred.
- **A bill** has a name (the logo follows as you type, as on Patungan, §7.5), an **amount** (integer rupiah > 0; IDR
  only, like shares), how it **repeats** (weekly · every 2 weeks · monthly · yearly), the **first due date**, and
  optionally the **wallet** it's paid from and its **expense category** (the payment sheet asks for the category when
  none is set, and remembers both). The editor says when it falls: "Due every month on day 31; in shorter months on
  the last day."
- **The tab** (`(tabs)/bills`, third, between Patungan and Charts; on wide web the third rail item, a centred
  column): the period header shared with Home and Charts (§8.5); a card "Rp 2.472.000 not paid yet, of Rp 5.210.000"
  with a bar of what's paid ("All paid: …" when done, "Nothing due this month" when none); the **calendar** — the
  period's days in Monday-first weeks, each with its number top left (today in `primaryText`, bold; 0.14.1, owner: no pill, so the logo gets the room), the
  logo of its first bill (unpaid first) under it in a row of its own, so the two never touch, and "+N" at the logo's
  top right when more are due, a small dot when one is late, dimmed when all that day is paid, every day a soft
  square tile so the grid reads (0.14.1, owner: no grid, then tall tiles, looked bad; the logo takes what the tile leaves under the number, 16–28), the selected day a step darker with a ring (owner, after the first build: the big today circle ran into the logo). Under it the selected day (today, else the period's first due day)
  as cards: badge, name, "Due today" / "Due tomorrow" / "Due 20 Dec" / "Not paid yet, due 1 Dec" / "Paid 2 Dec"
  (calm, never red), the amount, and **Pay** + **Edit**, or **See the transaction** once paid. A day with nothing:
  "Nothing due on this day." with "Add a bill" (that day as the first due date). Then **All bills**: each with "Monthly
  · next 31 Dec 2026" (or "From Shared"), ended ones last. Amounts are not hidden by the eye here (§8.6). No bills:
  an empty card that says what it's for, with "Add a bill".
- **Pay** (like Patungan's Paid): a sheet with the amount (the bill's, changeable for a month that cost more or
  less), the wallet and the expense category (lists that open in place), today's date and the note (the bill's
  name). Saving writes **one expense transaction** linked to the bill and the due day (`bill_id`, `bill_due`), with
  Undo; the wallet and category become the bill's. Any unpaid due day can be paid, early ones too.
- **"Left" counts the bills not paid yet** (§3): Home's summary card says it under "left": "Counts Rp 1.150.000 in
  bills not paid yet" (the web's wide Home too); the bell's "tanggal tua" message uses the same "left".
- **Ending and deleting:** a bill with payments is **ended** ("End bill": nothing due after today, payments stay;
  Undo; "Start again" in its editor); one without payments is deleted (confirm + Undo, same id).
- **A shared subscription as a bill:** the share editor has a **Show in Bills** switch (offered once the database has
  the 0.14.0 migration). On: the share's price shows on the calendar every month on its billing day, first on the next
  billing day from the day it was turned on; it takes the share's name, logo, price and end; Pay records the owner's
  own charge as an expense (members' payments stay income, on Patungan). Off: it leaves the calendar (its payments
  stay as ordinary expenses). Edit on such a bill opens the share.
- **Backups** carry the bills and the payments' links (§11, `schemaVersion` 7); older backups restore with none.
- Not in 0.14.0: reminders in the bell before a due day (no OS notifications at all, §1), other currencies.

### Credit cards — "Kartu kredit" (0.15.0, owner 2026-12-15 / 18 / 22)
*Owner's case:* every month bills (gym, internet, iCloud, Netflix in US dollars, the shared subscriptions), an
installment and some one-off purchases go on a credit card; the month after, the card is paid from the main wallet.
Recording the card payment as spending as well as the purchases would count everything twice. Of three designs the
owner chose **option B**: the card has a screen of its own. The plan and its experiments are in
`docs/PLAN-0.15.0.md` (not in the repo: it holds real statement figures); the cycle rules are `src/utils/creditCard.ts` (pure, tested).
- **A card is a kind of wallet** (`wallets.kind` = `card`), chosen when it is added and never changed; never the main
  wallet. It has a **statement day** (1–31, a shorter month's last day), the **days until it is due** (1–60: a
  bank may print on the 20th and want the money 16 days later, so 6 Oct, 5 Nov, 6 Dec — never a fixed day of
  the month), an optional **limit**, and the **debt already on it** when it is added ("utang lama", below).
- **Its balance can go below zero**: what is owed shows as **"Utang Rp X"**, never "−Rp X"; money on the card (paid
  too much) as "The card holds Rp X". Over the limit is allowed, with a calm note ("Rp 120.000 over the limit"), never
  red. **All wallets** shows one net number: money minus what the cards owe. A card has no starting balance and no
  "since" day: every purchase on it counts, whatever its date.
- **Spending on the card is ordinary spending**, in its period by the day it happened (an expense whose wallet is the
  card). **Paying the card is a move** from a wallet to the card: never spending, not even with "Count moves" on. No
  move from a card to a wallet (no cash advance).
- **A statement** (cycle) collects the charges from the day after the previous statement through the statement day;
  its total = the previous total − payments − refunds + charges (the bank's arithmetic). **To pay** = the latest
  statement's total − what was paid since (never below 0). Not stored: worked out from the rows.
- **Bills paid with a card are recorded by themselves** (owner 2026-12-15): when the app opens, every due day of a
  bill whose wallet is a card, up to today, becomes an expense on the card with the bill's category, dated on its due
  day, with a toast ("Gym Rp 350.000 recorded on Kartu kredit", Undo) and a message in the bell. A bill keeps a
  **recorded-through day**: a recorded day deleted by hand (or undone) is never recorded again. The database records
  them in one call per bill (`record_bill_dues`) that skips days already recorded, so two devices never record a day
  twice (a unique index on the bill and the due day). A card bill needs a category; on Tagihan it has no **Pay** (bills
  from ordinary wallets keep it). It is looked for at most every 5 minutes, on opening the app and on coming back to
  it; the bell's message opens the card.
- **Installments** (cicilan, rupiah; owner 2026-12-18, A1): a card bill with a **price and a number of months**.
  Each month's part counts in Spent that month, as the bank bills it; equal whole-rupiah parts, the remainder on the
  first. It ends after the last part. Shown with "7 of 12" and what is left ("Rp 3.000.000 left, ends May 2027"). An
  installment already running when it is added starts on its first part's month and is recorded from today on.
- **Match the statement** (owner 2026-12-18, B1): on the card screen the owner types the printed total. A difference
  explained by charges of the last 3 days before the statement day is **timing** (the bank posted them later; they
  are on the next statement): offered as "on the next statement", nothing recorded. What is left is **money** (an
  exchange rate, a fee, interest): one expense on the card in the category **"Selisih kartu" / "Card difference"**
  (made when first needed), on the statement day, with Undo — a refund when the bank says less. The printed total
  and that expense are saved together (`match_card_statement`), and the statement is then marked matched
  (`card_statements`); the screen says when the latest one isn't.
- **A refund** (owner 2026-12-18) **lowers its category's spending** in its period: an expense marked as a refund
  (`transactions.refund`) counts as minus in Spent, in its category and in the balance. It is not income. In the lists
  it shows "+Rp X" and says "Refund".
- **The debt already on the card** ("utang lama", owner 2026-12-15): the purchases behind it were never recorded in
  TangTu, so paying it **is** spending, in the old "Kartu kredit" category, as the owner did before 0.15.0. Paying
  the card while some of it is left records that part as an expense from the paying wallet that pays the card's old
  debt (`transactions.old_debt_card_id`) and the rest as a move. What the card owes = its new debt + the old debt not
  paid yet. Once it is paid, TangTu offers to archive the old category (archive, never delete).
- **The transaction form** says, for a card, which statement a purchase goes on ("On the 20 Dec statement, due
  5 Jan"); recording "pay the card" as an expense from a wallet (a category named like the card's old one) shows a
  hint with **Make it a move to the card** ("Spending on the card is already counted"), once no old debt is left (while
  some is, paying it is spending). A move into a card comes from the main wallet by default; a card is never offered
  as "from".
- **On the Tagihan calendar** (owner 2026-12-18) the card's due day shows **"Pay the card"** with what is left to
  pay; **Pay** opens the card's pay sheet (the amount, the wallet it comes from, the old-debt part) and **Open the
  card** its screen. It is not part of the period's bill total (the card's bills are in it already). It lowers "left"
  only in the main wallet's own view (the card is paid from it), on the phone and the wide Home, never in All wallets,
  where the card's spending is already counted.
- **The card screen** (option B, `wallet/[id]`, opened from Home's **Owed now** when the card is the shown wallet —
  **Open the card** on the wide Home —, Manage wallets, Tagihan and the bell): what is owed with a
  bar of the limit; the statement to pay (total, due day, "matched" or **Match the statement**, and **Pay from Main
  wallet**); the running cycle (spent so far, card bills still to come, the estimate); each installment with its
  progress. Amounts are not hidden by the eye here, as on Tagihan.
- **Backups** (`schemaVersion` 8) carry the cards' fields, the old debt, the refunds, the installments, the
  recorded-through days and the matched statements. Older files restore with no cards; 0.14.x and older refuse an 8.
- Not in 0.15.0: a minimum payment, interest worked out by TangTu, cash advances, other currencies, the bank's own
  data.

### Home
- **Balance** (since 0.7.0): the shown wallet's balance (or all wallets') sits at the top of the summary card,
  under the wallet pill, hidden with the other amounts. Since 0.7.1 the card's first row is the wallet pill, the
  eye and Details, all three **44 high** since 0.14.2 (the eye a round `IconButton`, Details a `DetailsPill`; they
  were 22-high pills beside a 44 wallet pill, audit T1); "This month" (or the period's name) labels Spent | Income instead. Under the stats: "Moved in Rp X · out Rp Y" when moves aren't counted (or
  "Moved between wallets: Rp Z" on All wallets), and a **Move money** button once there are two wallets.
- **Summary card** (since 0.3.0, owner): caption = "This month" / "This period" (or the period's name when
  another one is shown) + eye pill + "Details" pill → **Spent | Income side by side at the same size**
  (`title`; spent in the money colour, income in `success`, muted at Rp 0) → a small line **"Rp Y left"**,
  shown **only once the period has income** (without income it would just be minus the spending); over the
  income it reads "Rp X more than your income", in muted text, never red (§5) → a row of 3 tappable stats:
  **Top category** (icon badge + name), **Daily average**, **Transactions**. Amounts start hidden (§8.6).
- **Search on Home** (since 0.3.0, replaces the `search` screen and the magnifier): a field between the card
  and the list. Touching it turns search on: the card gives way (fade) to one line "12 transactions · Rp 340.000
  spent"; under the field, **date chips** — This month (the period Home shows) · Last month · 3 months · All
  time · Pick dates… (from, then to) — and **category chips** (every category with transactions, archived
  dimmed). The list shows the matches live (note `LIKE`, or a category name in either language), grouped by
  day, newest first, max 200. "Cancel" or Back turns search off and resets it. "Month" reads "period" when the
  start day isn't 1; when another period is shown, the first two chips carry its name.
- **List:** newest first, grouped by day ("Today", "Yesterday", "Mon, 6 Oct") with the day total on the
  header's right. Row = category badge (§7) · category name (or the note as the headline with the category
  below — TracKar's "subject first" rule) · time · amount (expense in `text`, income in `success` with `+`).
- Empty state: a soft card "No spending yet this month" + "Add the first one".

### Home on a wide web window — layout E, "Buku kas" (0.6.0)
Owner, 2026-11-26, from five proposals. Left: **Filters**, always visible — the search field, the date choices
(the shown period, the one before, 3 periods, all time, "Pick dates…" with two day fields starting as the shown
period) and the categories with transactions (archived dimmed); "Clear filters" once one is set. Right, in a
column up to 1200 px: the period header with the bell and Settings; the **summary card** (since 0.6.2, owner:
the figures must catch the eye; it replaced "the totals in one line") — caption with the eye and Details,
**Spent and Income large** (30 px) side by side, then Left (only with income; "More than your income", calm, when
over), Daily average and Transactions, which move to the next line together on a narrower window; while
filtering, the same card with what the filters found (spent, count). Then the **quick-entry card** (roomier
since 0.6.2): the title with Expense | Income on its right; fields 56 px high — the amount large (24 px, in the
kind's colour: `Rp`, dot grouping, up to 15 digits since 0.8.0, the font smaller for long ones, and the amount in
words under the row from a billion up), the category (the browser's own list: most-used first; type a
letter to jump; drawn with TangTu's chevron and the chosen category's badge inside) and **New** for a new one; then
the note (stretching), the day (the browser's date field, today by default) and Save. The two groups wrap whole on
a narrower window. **Tab** moves between them and **Enter** in any field saves. With no categories yet (a new
account, §7.3) the line under the row says how to add one straight away. After saving: toast with Undo, the amount and the note empty and the cursor back in the amount;
the kind, the category and the day stay (the next entry is often alike). Missing amount or category: that field
gets the focus and a calm line says what to do (§4's words). Below: the **table** — grouped by day (day total on
the right), each row time · category · note · amount, then **Again · Edit · Delete** buttons; the row opens the
editor. A search runs only once a filter differs from the defaults; until then the table is the period's list.

Wallets on the wide layout (0.7.0, owner): the left panel starts with **Wallets** — each with its balance, the
shown one marked, **All wallets** at the bottom, then Add and Manage. The balances are hidden by default; the eye
reveals **only the shown wallet's** balance, or every one while All wallets is shown (owner). The period header's
caption is the shown wallet's name; the summary card starts with **Balance** (large) and ends with the move line.
Quick entry gets a third kind, **Move** (with two wallets or more): From · swap · To instead of the category; for
an expense or income, a wallet field ("Pay from" / "Into") when there is more than one. The table shows moves on
their days ("Moved to …", "Moved from …"); a move opens its editor. While filtering, the table shows only
transactions.

### Add transaction (the critical path)
Top to bottom, in the order you think it (layout since 0.2.0, owner-approved):
1. `Expense | Income` segmented control (default Expense) — first, because it sets the amount's colour and
   which categories show.
2. **Amount**, big and **centred** (like a payment screen), `Rp` and live dot grouping, an underline, and a
   muted hint "Tap to enter the amount" / "Tap to change". **The number pad is closed when the screen opens**
   (new and edit alike — owner, 0.2.0: see the whole screen first, open the pad yourself). Tapping the amount
   slides the in-app pad up above Save (blinking caret; steady with reduced motion). **A long amount steps down
   instead of being cut off** (0.7.3): the symbol ("Rp") is drawn smaller than the number, and the number goes
   44 → 36 → 30 → 26 → 22 px as digits are added, to the largest size that fits the screen (on a 390 px phone 9
   digits keep 44 px, 12 digits get 30 px). Before this, from the 9th digit the web showed "Rp 200.000.0…", which hid
   what the amount was. **From a billion up (10–15 digits, 0.8.0, owner's option C)** the large line reads the amount
   in words — "Rp 125,4 triliun" / "Rp 125.4 trillion" (miliar/billion, triliun/trillion; floored to one decimal, so
   it never says more than was typed) — and the exact number sits small under it, so a missing or extra zero is
   easy to spot. The pad has **000** and
   **⌫** keys, **quick amount** chips (10.000 · 20.000 · 50.000 · 100.000 — number only, one size) and **⌄** to hide it. The pad also
   steps aside when a category is picked, the day chip or the note is touched, or Back is pressed. The pad and
   the keyboard never share the screen: opening the pad (by tapping the amount or by Save's nudge) closes the
   keyboard. (The day and the note ride above both, step 4.)
3. **Category grid**: 4 per row, icon badge + name, **most-used in the last 60 days first**, last tile
   "+ New" (opens the category editor inline — pick a §7.3 template or start blank — then selects the new
   category). The app starts with **no categories** (§7.3), so the very first purchase goes amount → "+ New" →
   tap a template → Save; after that the 5-second path applies.
4. Optional, on one line, **docked at the bottom above Save** (0.10.0, owner's option B3): the **day** as a calendar
   leaf (the month on a band in the theme's colour over the day number, 46 px, the note field's height; tap →
   sheet with Today · Yesterday · Pick a date…; screen readers hear "Today" or the date) and the **note** field
   ("Add a note (optional)"). While the pad is open they sit right above it, so a note is typed straight after the
   amount without closing the pad (tapping the note swaps the pad for the keyboard); while the keyboard is open
   they ride on it with Save (on the web, iPhone included, since 0.10.2: the page is sized to what the keyboard leaves
   visible, §13 phase 9). Before 0.10.0 they sat under the grid, hidden behind the open pad, with a "Today ▾"
   chip that left the note too little room.
5. **Save** (primary pill, pinned at the bottom) → closes, success haptic, toast "Rp 25.000 · Food & Drinks"
   with **Undo**. **Save is always enabled and always says "Save"** (owner, 0.2.0: no disabled button). Pressed
   with something missing, it takes you there, calmly (primary-text colour, never red, §5): no amount → the
   pad opens, the amount shakes and "Enter the amount first" replaces its hint; no category → the pad closes,
   the grid scrolls into view and shakes, and "Pick one to save" shows under its label. Warning haptic; the
   line is announced to screen readers; no shake with reduced motion. The line goes once that part is filled,
   and stays gone: emptying the amount again doesn't bring it back until Save is pressed again.
6. The category grid shows only the chosen kind's categories, also in the moment right after Expense | Income
   is switched. After Delete, the form keeps showing the deleted transaction while it slides away.
7. **Wallets** (0.7.0): with more than one wallet, a card under the amount says which one ("Pay from" / "Into",
   the shown wallet by default) and opens the wallet sheet.

**Move money** (0.7.0, owner: simple, not a transfer form): a third choice in the segmented control, **Expense |
Income | Move**, shown once there are two wallets (and from Home's "Move money" button). The amount as above, then
a **From** card, a round **swap** button and a **To** card, each with the wallet's balance and, under To, the
balance after the move. Picking the To wallet as From swaps them. No category. Day and note as above; Save →
toast "Moved Rp 3.000.000 · Main wallet → Savings" with Undo. A move is edited from its row (`move/[id]`), where
the kind can't change; Delete confirms, then offers Undo.

---

## 5. Behaviour rules (TracKar's)

- **Acts immediately, offers Undo:** saving, editing, archiving.
- **Deleting asks first, then still offers Undo** ("Delete this transaction?" → toast with Undo).
- **Restoring a backup confirms** (replaces everything) and keeps a safety copy (§11).
- **Every confirmation is a dialog**: the system's on the phone, TangTu's own in the web app (same words and
  buttons; Escape or a tap outside is Cancel) — 0.6.0.
- **Online, calmly** (since 0.5.0): reading and saving need a connection. No connection, or a paused project,
  shows "Can't reach your data" with **Try again** — never a technical message, and never an empty screen that
  looks like there is no data. A save that fails keeps the form open with everything typed and says so;
  nothing is half-saved. An Undo that fails says so too.
- **Signing out asks first** ("Sign out? Your data stays in your Supabase project.") and clears this device's
  markers (§11), so the next account starts clean.
- **No nagging:** no budget-exceeded notifications, no streaks, no red shaming. Over budget is shown
  calmly ("Rp 50.000 over", in `text`, not `danger`).
- **Swipe left** on a row → **Again** (log the same amount and category in the same wallet now) · **Edit** · **Delete**;
  **long-press** → a small sheet with the same actions (TracKar's notes pattern).
  Scrolling always wins (0.9.0): a swipe starts only after 15 pt sideways before 10 pt up or down, a scroll that starts
  on a row scrolls the list, only one row is open at a time, and an open row closes when the list scrolls or the row is
  tapped (the tap doesn't open the transaction). `SwipeActions` is TangTu's own since 0.9.0: the library's swipeable
  row left `touch-action: none` on every row in the web app.
- **Search** (on Home since 0.3.0): by note or category name, with date chips and category chips.
- **Moves aren't spending or income** (0.7.0, owner): moving money between your own wallets changes their
  balances, not what you spent or earned, so the monthly figures stay true. **Count moves** (Manage wallets, off
  by default, recommended off) makes the shown wallet's money moved out count as spent and moved in as income
  ("Left" and the daily average follow; categories and charts don't); on All wallets moves never count. A
  preference: it travels in a backup.

---

## 6. Design system — TracKar's "Playful Productivity" (copy, don't redesign)

Soft-UI, card-based, generous radius, soft diffused **tinted** shadows, friendly rounded **Nunito**. Cute
but not childish; calm, not corporate. **UI in English and Bahasa Indonesia (§6.5). No emoji in the UI.**

### 6.1 Themes (six, chosen in Settings only)
TracKar's three:

| Token | Cherry Blossom `sakura` | Light `light` | Dark `dark` (default since 0.6.7) |
|---|---|---|---|
| `background` | `#FCF6F9` | `#F6F7F9` | `#1A1B26` |
| `surface` | `#FFFFFF` | `#FFFFFF` | `#24283B` |
| `text` | `#4A3540` | `#1D2027` | `#C0CAF5` |
| `textMuted` | `#7A6570` | `#666B78` | `#9AA0C4` |
| `border` (decorative only) | `#F6E3EB` | `#E9EBF0` | `#2F3450` |
| `accent` (money colour) | `#9C5562` | `#2F62D6` (TracKar: `#167A4F`, changed 0.4.0) | `#7DCFFF` |
| `accentAlt` | `#E88FAE` | `#4C7DF0` | `#BB9AF7` |
| `primary` (fills: buttons, FAB, selected chips, rings) | `#E88FAE` | `#2F62D6` | `#BB9AF7` |
| `onPrimary` | `#3E1A2C` | `#FFFFFF` | `#1A1B26` |
| `primaryText` (brand-coloured text/icons) | `#A94273` | `#2F62D6` | `#BB9AF7` |
| `outline` (outlines of pressable controls) | `#B87894` | `#8E94A3` | `#6D7399` |
| `toastAction` (0.14.1: Dark was `#1A1B26`) | `#F6B8CD` | `#8FB0FF` | `#BB9AF7` |
| `success` (income) | `#357A4B` | `#167A4F` | `#9ECE6A` |
| `danger` (destructive only) | `#C33F55` | `#C8343A` | `#F7768E` |
| `track` | `#F8E6EE` | `#F0F1F4` | `#2F3450` |
| `shadow` | `rgba(232,143,174,0.28)` | `rgba(17,24,39,0.08)` | `rgba(0,0,0,0.35)` |
| card `shadow` | `0px 6px 18px rgba(232,143,174,0.18)` | `0px 4px 14px rgba(17,24,39,0.06)` | `0px 6px 18px rgba(0,0,0,0.3)` |

TangTu's own (0.4.0, owner-approved; light themes use the light tints, Pitch Black the dark tints):

| Token | Matcha `matcha` | Iced Latte / Kopi Susu `latte` | Pitch Black / Hitam Pekat `black` |
|---|---|---|---|
| `background` | `#E9F0DF` | `#F8F3EC` | `#000000` |
| `surface` | `#FAFCF6` | `#FFFDF9` | `#121212` |
| `text` | `#26321A` | `#3B2F27` | `#E6E6E6` |
| `textMuted` | `#53604A` | `#6A5D54` | `#A3A3A3` |
| `border` (decorative only) | `#D6E2C8` | `#EEE4D8` | `#262626` |
| `accent` (money colour) | `#3F5320` | `#8A5A3B` | `#E8C27A` |
| `accentAlt` | `#9DBE5E` | `#C89B72` | `#C9A35E` |
| `primary` | `#9DBE5E` | `#C89B72` | `#E8C27A` |
| `onPrimary` | `#22300D` | `#2E1E12` | `#1A1405` |
| `primaryText` | `#4A651C` | `#8A5232` | `#E8C27A` |
| `outline` | `#6A7C56` | `#94806F` | `#6B6B6B` |
| `toastAction` (0.14.1: Pitch Black was `#5C4300`) | `#C9E39A` | `#E8C9A6` | `#E8C27A` |
| `success` (income) | `#1C6B58` | `#336B3F` | `#8FD6A8` |
| `danger` (destructive only) | `#A8372C` | `#A33F33` | `#F28B82` |
| `track` | `#DEE8D0` | `#F0E7DC` | `#1F1F1F` |
| `shadow` | `rgba(74,101,28,0.16)` | `rgba(138,90,59,0.16)` | `rgba(0,0,0,0.6)` |
| card `shadow` | `0px 4px 14px rgba(38,50,26,0.08)` | `0px 4px 14px rgba(59,47,39,0.08)` | `0px 6px 18px rgba(0,0,0,0.5)` |

- The first three are TracKar's values — copying `themes.ts` (§0 step 4) brought them in; the tables are the check.
- Order in Settings (owner, 0.4.0): Light, Dark, Cherry Blossom, Pitch Black, Matcha, Iced Latte. **The default is Dark since
  0.6.7** (owner, 2026-11-29; Cherry Blossom before): a first start, or a device that never saved a choice. A saved
  choice is kept — Cherry Blossom included, since an old default and a deliberate pick look the same.
- **Contrast (WCAG AA), checked by a test for every theme:** meaningful text/icons ≥ 4.5:1 on `surface`,
  `background` and `track`; `onPrimary` on `primary`; outlines of pressable controls ≥ 3:1; the 8 tints. The
  new themes pass with **no** accepted exceptions (§14.8's list is for TracKar's values only). `primary` is a
  fill; brand-coloured text uses `primaryText`. Dark is navy; **Pitch Black is the one true-black theme**
  (owner, 2026-11-22 — replaces TracKar's "never pure black" rule), with soft grey text rather than white.

### 6.2 Typography (`AppText` is the only text component)
| Variant | Family | Size / line |
|---|---|---|
| `display` | Nunito ExtraBold | 26 / 32 |
| `title` | Nunito ExtraBold | 19 / 24 |
| `heading` | Nunito Bold | 15 / 20 |
| `body` | Nunito SemiBold | 14 / 19 |
| `label` | Nunito Bold | 13 / 17 |
| `caption` | Nunito SemiBold | 12 / 16 |

Each weight is its own `fontFamily` (Android ignores `fontWeight` for custom fonts). Follows the phone's
font size up to **1.3×**; text boxes use `minHeight`, never `height`; big numbers use
`adjustsFontSizeToFit` + `numberOfLines={1}`. Three-letter months everywhere, from the month tables of §6.5 (never Android's "Sept").

### 6.3 Shape, spacing, components, motion
- `radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 }` (`xl` = a sheet's corner, 0.14.6; the veil behind a sheet or dialog is `SCRIM`); `spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 }`.
- Card = `surface`, radius `lg`, padding 14, theme shadow. Touch targets ≥ 44 pt (`hitSlop`).
- **Hover (web only)** (0.14.6, audit T8): `Touchable` hands its style `{ pressed, hovered }`; `hovered` is true only
  with a mouse over it in a browser, never on a phone. A thing that turns its fill a step darker when pressed does the
  same on hover (rows, cells, pills, round and soft buttons); a card or a filled `primary` button only shrinks on press
  and has no hover.
- **`accent` is the money colour** (0.14.5, audit T7): it colours amounts and chart bars, never ordinary text. A
  Settings row's value ("English", "Dark") is `muted`; What's new's section headings (New / Improved / Fixed) share one
  marker, `primaryText`, and are told apart by their words.
- **A card has a title** (0.14.4, audit T3): a card's title is `heading` (15 bold, the text colour) and the sentence
  under it `body` in muted, not a grey 12 px caption over a bold line (Charts' three cards). A figure's name on the
  Home summary (Balance, Spent, Income) is `label` (13); the smaller stats under it keep `caption`.
- **A press never dims** (0.14.3, audit T2; `src/theme/press.ts`). Something with a fill (a pill, chip, cell, sheet
  row, round button) turns that fill one step darker (`track` → `border`, transparent/`surface` → `track`);
  everything else shrinks a little: a card or list row 0.985, a button / chip / swatch / the round "+" 0.97, a text
  link or bare icon 0.96. Dimming is for *disabled* only, and is 0.4 everywhere (`DISABLED_OPACITY`); a dimmed ended /
  paid / used item is a state, not a press, and keeps its own value.
- **Round icon buttons are `IconButton`** (0.14.2, audit T1): `md` 36 with a slop to 44 (headers, rows, sheets,
  month arrows) or `lg` 44 (steppers, the backup bar, the move swap, the eye); `soft` (`track`), `outline` (`surface`
  with a border: the Home header's bell and gear) or `primary`. Pressed = the fill one step darker; disabled = 40%.
  No hand-made round buttons in screens. (Chips such as the number pad's hide key and the wide table's row tools
  are not icon buttons.)
- Components behave exactly as in TracKar: Button pill 48/36; SegmentedControl (track + raised thumb);
  BottomSheet (260 ms ease-out, shared-value transform, inputs focus `onOpened`; since 0.14.1 its handle (`outline`)
  drags down to close); ToastHost (0.14.1, owner's option B "Pulau ringkas": a
  dark capsule at the top centre that hugs its content, `text` as the fill in light themes and `track` with a `border` hairline
  in dark ones; an icon by kind (done: tick in the mint ink, deleted: bin, archived: box, both slate ink), the message on at
  most 2 lines, then the action in `toastAction` with a ring that runs down the 5 s; holding it stops the clock, pushing
  it up closes it, tapping the message closes it; with a screen reader on, a toast with an action stays until closed;
  one at a time, at most 560 wide); SwipeActions (84 pt buttons); FAB 56 pt that **hides on
  scroll down** and returns on scroll up; MonthSwitcher `‹ October 2026 ›`; ThemedSplash (spring in, hold
  1.1 s, fade 320 ms).
- Haptics: **tick** for small changes (category pick, number-pad keys, eye), **success** on save.
- 200–260 ms, ease-out / in-out cubic; respect reduce-motion; **never animate a value swap by remounting**
  (`key` + `entering` flickers on Android) — keep both states mounted and cross-fade (TracKar's `AmountText`).

### 6.4 Brand
- **App icon (since 0.6.5): "the last day on the calendar", in Pitch Black** (owner, 2026-11-29, chosen from
  five directions on a Claude canvas — lettermark, calendar, crescent coin, coin mascot, wallet T — and recoloured
  from Cherry Blossom to Pitch Black at the owner's request; it replaces the earlier plan of TracKar-style clay
  artwork). A calendar page on a `#1F1F1F` tile: card `#2E2E2E`, gold header `#C9A35E`, rings `#E6E6E6`, days
  `#4A4A4A`, and the last day — the one before payday — lit in gold `#E8C27A`. Masters in `assets/brand/`
  (with the sizes and safe zones); a simplified version below 48 px. Android: adaptive foreground inside the
  66 dp safe circle, background `#1F1F1F`, monochrome for themed icons. Web: rounded "any" icons, a maskable
  one, the Apple touch icon, the favicon. The native splash shows the icon on `#FCF6F9` before the themed
  splash takes over; since 0.6.7 the native splash, the loading screen and the web app's colours are Dark's
  `#1A1B26`, the default theme's background.
- **Splash (TracKar's `ThemedSplash`, re-worded):** the wordmark **TangTu** (display size, `primaryText`),
  under it **Tanggal Tua** (caption, `textMuted`, letter-spaced), then the tagline in the app's language —
  **"Selamat Datang di Tanggal Tua"** / **"Welcome to Tanggal Tua"** (body; English since 0.6.5). Same motion as TracKar: the wordmark springs in, the two lines follow, hold
  1.1 s, fade 320 ms. These three lines are fixed brand copy (see §0.1).

### 6.5 Languages — English | Bahasa Indonesia

**Behaviour**
- Settings → **Language**: **System default** (default) · English · Bahasa Indonesia. "System default" picks
  Indonesian when the phone's first language is Indonesian, English otherwise. Switching applies at once,
  no restart, and the choice travels in backups (`language` preference, validated by `sanitizePrefs`) and,
  since 0.9.0, with the account (§11).
- **Brand lines never change:** TangTu and Tanggal Tua, in both languages; the tagline "Selamat Datang di Tanggal
  Tua" in Indonesian and "Welcome to Tanggal Tua" in English (0.6.5) — "Tanggal Tua" is never translated.
- **Tone:** Indonesian is casual and warm — **"kamu"**, never "Anda" — with a light Gen Z touch that never
  hides the meaning ("Catat", "Sisa", "Hari ini kamu belum jajan"). English is friendly and plain. Same
  meaning in both; neither is a word-for-word copy of the other.
- **Everything the user reads is translated**, including screen-reader labels, toasts, dialogs, empty
  states and What's new. **Text the user typed** (notes, renamed categories) is never translated.

**Glossary (use these words consistently)**
| English | Bahasa Indonesia |
|---|---|
| Spent | Keluar |
| Income | Masuk |
| Left | Sisa |
| Transaction | Transaksi |
| Category | Kategori |
| Month / Period | Bulan / Periode |
| Today / Yesterday | Hari ini / Kemarin |
| Add / Save / Edit | Tambah / Simpan / Ubah |
| Delete / Archive / Restore | Hapus / Arsipkan / Pulihkan |
| Undo / Again | Batalkan / Lagi |
| Backup / Restore backup | Backup / Pulihkan backup |
| Settings / Theme / Language | Pengaturan / Tema / Bahasa |
| Recap / Details | Rekap / Detail |
| What's new | Yang baru |

**Dates and numbers** (own tables, not `Intl` — same output on every phone)
- Months EN `Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec`; ID `Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des`
  (plus full names for headers: "October 2026" / "Oktober 2026").
- Weekdays EN `Mon Tue Wed Thu Fri Sat Sun`; ID `Sen Sel Rab Kam Jum Sab Min`. Day headers "Mon, 6 Oct" /
  "Sen, 6 Okt". Time 24-hour in both.
- **Money is the same in both:** `Rp 1.250.000`.
- Plurals: English only ("1 transaction" / "3 transactions"); Indonesian has none ("3 transaksi").

**Words stored as data**
- **Template categories** (made from a §7.3 template and not renamed) keep `name = NULL` and a
  `template_key`; their name is shown from the dictionary, so they follow the language. Renaming one stores
  the user's text in `name`, which is then shown as typed (owner, 2026-11-18).
- **Bell messages** store `kind` + `params` and are rendered when shown (TracKar stored plain sentences;
  that would freeze them in one language).
- **What's new** entries carry both texts: `{ version, date, en: {...}, id: {...} }`.

**Implementation**
- `expo-localization` for the phone's language (check its API in the current docs).
- Own typed dictionaries, no i18n library needed for two offline languages: `src/i18n/en.ts` is the source
  of truth; `src/i18n/id.ts` is typed `satisfies Messages`, so **a missing Indonesian key is a type error**.
  `useT()` returns `t(key, params)` with `{name}` interpolation; `plural(n, one, other)` for English.
- **No user-visible string literals in components** — everything goes through `t()` (enforced by a test).
- **Indonesian is often 20–30% longer.** Every screen is checked in Indonesian at 1.3× font: nothing clipped,
  pills and buttons grow (`minHeight`), no fixed widths around text.

---

## 7. Categories: icons and tints

Every category = **icon badge** (Ionicons outline glyph in the tint's *ink*, on the tint's *fill*, 38 pt
rounded square radius 12 — TracKar's task-card badge) + name. Identity never relies on colour alone.

### 7.1 Tints (12 since 0.8.0, contrast-checked: ink ≥ 4.5:1 on its fill **and** on `surface`/`background`)
| Key | Light & Cherry Blossom — fill / ink | Dark — fill / ink |
|---|---|---|
| `rose` | `#FDE2EC` / `#B23A68` | `#4A2B3B` / `#F7A1C0` |
| `peach` | `#FFE5D4` / `#A94F17` | `#4A3326` / `#FFB38A` |
| `amber` | `#FFF0C2` / `#7D5800` | `#463C22` / `#F2CC6B` |
| `mint` | `#DCF2E3` / `#2B7448` | `#273F33` / `#8FD6A8` |
| `teal` | `#D3F0EF` / `#1D6E6E` | `#213E43` / `#7FD6D6` |
| `sky` | `#DDE9FF` / `#2F5FCF` | `#26365A` / `#9DB8FF` |
| `lavender` | `#EBE3FB` / `#6447BD` | `#352E55` / `#C3A6FA` |
| `slate` | `#E7E9EF` / `#545C6C` | `#313548` / `#B9BFD4` |
| `red` *(0.8.0)* | `#FFDAD6` / `#B8261A` | `#4F2522` / `#FF8F85` |
| `lime` *(0.8.0)* | `#E5F4BC` / `#4A6600` | `#354118` / `#C6E86B` |
| `indigo` *(0.8.0)* | `#DEDFFC` / `#3B3AB0` | `#2B2D5E` / `#A9AEFF` |
| `magenta` *(0.8.0)* | `#F9DAF3` / `#9C1FA0` | `#47203F` / `#F290E8` |

Measured: light inks 4.56–5.66:1 on their fill, 5.50–6.72:1 on white; dark inks 6.07–7.06:1 on their
fill, 7.04–9.45:1 on `#24283B`. The four added in 0.8.0 keep the same soft style and the same rule: at least
4.88:1 in every light theme and 5.88:1 in every dark one.

**Twelve, not sixteen (0.8.0, owner).** The owner asked for more colours the eye can tell apart. Two tries were
rejected: eight more pastels (each next to an old hue: cherry by rose, grape by lavender, stone by slate), which
looked alike; then a bold row (strong fills, white icons), which told apart well but broke TangTu's soft,
transparent look, made some categories look more important than others, and put an alarm-red badge next to
expenses (§5: nothing shames, no red). Past about ten to twelve colours people can't tell swatches apart at a glance
in any style, and every category also has its icon, so four soft hues fill the gaps the first eight left: red, lime,
indigo and magenta. New categories take them after the first eight (`TINT_ORDER`); the picker lays all twelve out
as two rows of six around the colour wheel (`TINT_PICKER_ORDER`). An app older than 0.8.0 shows an unknown tint as
`slate`. **Tints are for badges, not chart colours:** as a chart palette they fail
colour-blind separation (amber↔peach, mint↔teal), so charts use one hue (§9).

### 7.2 Icon catalog (names verified in Ionicons; use the `-outline` variant)
| Group | Icons |
|---|---|
| Food & drink | `fast-food` `restaurant` `cafe` `pizza` `ice-cream` `beer` `wine` `nutrition` |
| Shopping | `cart` `basket` `bag-handle` `shirt` `pricetag` `storefront` `diamond` `gift` |
| Transport | `car` `car-sport` `bus` `train` `subway` `bicycle` `airplane` `boat` `speedometer` |
| Home & bills | `home` `flash` `water` `wifi` `phone-portrait` `tv` `receipt` `key` `bed` `construct` `hammer` |
| Health & care | `medkit` `medical` `bandage` `fitness` `barbell` `heart` `cut` `sparkles` `glasses` |
| Fun & hobbies | `game-controller` `film` `musical-notes` `ticket` `camera` `color-palette` `brush` `football` `basketball` `golf` `balloon` |
| Learning & work | `school` `book` `library` `newspaper` `laptop` `desktop` `briefcase` `business` |
| People & pets | `people` `person` `happy` `paw` `flower` `rose` `leaf` |
| Money & services | `card` `cash` `wallet` `trending-up` `shield-checkmark` `umbrella` `repeat` `cloud` `globe` `ribbon` `trophy` `rocket` |
| Other | `ellipsis-horizontal-circle` |

Not available in Ionicons (don't use): `piggy-bank`, `baby`; brand `logo-*` icons have no outline variant.
Re-check names against the installed `@expo/vector-icons` glyph map if the SDK changes.

### 7.3 Category templates (owner, 2026-11-18)
**Nothing is created automatically**: the app starts with no categories. These are **templates** offered
when the user creates a category — tapping one fills in its name, icon and tint, and the user can change any
of them before saving (icon from §7.2, tint from the 8 presets of §7.1). A category made from a template keeps
following the app language until it is renamed (§6.5). A template whose name an active category of the same
kind already shows is marked "Already added" and can't be picked again (active names are unique, §3).

| Kind | `template_key` | English | Bahasa Indonesia | Icon | Tint |
|---|---|---|---|---|---|
| Expense | `food` | Food & Drinks | Makan & Minum | `fast-food` | `peach` |
| Expense | `groceries` | Groceries | Belanja Dapur | `basket` | `mint` |
| Expense | `transport` | Transport | Transportasi | `car` | `sky` |
| Expense | `bills` | Bills | Tagihan | `receipt` | `slate` |
| Expense | `shopping` | Shopping | Belanja | `bag-handle` | `rose` |
| Expense | `health` | Health | Kesehatan | `medkit` | `teal` |
| Expense | `fun` | Fun | Hiburan | `game-controller` | `lavender` |
| Expense | `gifts` | Gifts | Hadiah | `gift` | `amber` |
| Expense | `other_expense` | Other | Lainnya | `ellipsis-horizontal-circle` | `slate` |
| Income | `salary` | Salary | Gaji | `cash` | `mint` |
| Income | `side_income` | Side income | Penghasilan sampingan | `briefcase` | `sky` |
| Income | `gift_income` | Gift | Hadiah | `gift` | `rose` |
| Income | `other_income` | Other | Lainnya | `ellipsis-horizontal-circle` | `slate` |

### 7.4 Category editor
Starts with the **template row** (§7.3, for the chosen kind) plus "Blank". Then: name field → **icon picker**
(sheet with the §7.2 groups as sections, 6 per row, search by name) → **tint row** (the 8 preset tints of
§7.1 as round swatches, selected ring; no free colour picker, so every badge stays readable in all three
themes) → live preview of the badge. A blank category gets the next tint in order so neighbours differ;
a template brings its own tint. Editing an existing category uses the same editor without the template row.

### 7.5 Service logos (0.11.0, owner 2026-12-13)
A shared subscription (§4) can show the **logo of its service**. These are **third-party trademarks**, the one
exception to "Ionicons only", accepted by the owner with these mitigations:
- They live in **one folder**, `src/brands/` (`logos.ts` + `NOTICE.md`), excluded from the MIT licence by `NOTICE.md`
  at the root; the README says so. Anyone who owns a mark can ask for its removal.
- **Only what Simple Icons offers** (single-colour paths, version 16.40.0), nothing taken from anywhere else. 0.11.0
  had the five services the owner uses: Spotify, YouTube, Netflix, Claude, Google Gemini. **0.11.1** (owner: "add
  them all") added 36 more: Apple Music, YouTube Music, TIDAL, Deezer, HBO Max, Max, Apple TV, Paramount+,
  Crunchyroll, Twitch, PlayStation, Apple Arcade, Google Play, iCloud, Google Drive, Dropbox, Notion, Figma, Zoom,
  Grammarly, GitHub Copilot, Perplexity, Cursor, Duolingo, Medium, Substack, Patreon, NordVPN, ExpressVPN, Surfshark,
  Proton, Proton VPN, 1Password, Telegram, Discord, X (41 in all). Simple Icons does **not** offer, so they get the
  monogram: Disney+, Prime Video, ChatGPT / OpenAI, Canva, Microsoft 365, Xbox, Nintendo Switch, Hulu, Peacock,
  LinkedIn, Slack, Midjourney, Google One, Adobe Creative Cloud, and Indonesian services such as Vidio, WeTV and
  iQIYI. The owner was told the list is meant to stay short (each is a third-party trademark in a public repository)
  and chose the long one; a logo can be taken out by deleting its entry (old data falls back to the monogram).
- **Matching a typed name (0.11.1):** whole words, any case, the **longest phrase wins** ("YouTube Music Premium" is
  YouTube Music, "Proton VPN Plus" is Proton VPN, "Claude Max" is Claude). A service whose name is also a plain word
  (Max, Medium, Notion, Cursor, Proton, X) only counts at the **start** of the name, so "Plan X" stays a letter; the
  "Use the first letter instead" switch covers the rest. Services can have other names ("yt" = YouTube, "ytm" =
  YouTube Music, "hbo", "psn", "twitter" = X). The suggestion chips show at most 4, titles that start with the typed
  text first.
- Drawn **in the brand's own colour only**, never recoloured to a TangTu tint, never reshaped, on a neutral badge.
  No wording that suggests a link with the service ("Spotify", not "Connected to Spotify"). **The tile, not the
  logo, adapts (0.11.1):** many marks are black (Notion, X, Medium, Apple TV, TIDAL…) and vanish on the dark themes'
  tile, so a logo that has less than 3:1 against the theme's neutral tile sits on white (or, for a pale logo on a
  light theme, near-black) instead (`logoTile`; a test checks all 41 logos on all 6 themes).
- **Fallback:** a service without a logo, or a stored key the app no longer knows (a logo removed later), shows a
  **monogram** (the name's first letter on a §7.1 tint), so old data and backups always display.

---

## 8. Interaction patterns (TracKar's, reuse them)

1. **Undo toast** after every immediate action.
2. **Confirm, then Undo** for deletes.
3. **Swipe left** → actions; **long-press** → same actions in a sheet.
4. **FAB hides on scroll.** One "add" button for the tabs that list things (0.14.1, audit I10): the round 56 `+`
   at the bottom right (`AddFab`) on Home, Patungan and Tagihan, shown once there is something listed (an empty screen
   has its own big button). Dompet and Kategori keep their wide "Add" button under the list.
5. **Period switcher** wherever numbers appear; Home and Charts share the chosen period.
6. **Hidden amounts (the eye)** — TracKar's `AmountText`/`AmountsToggle`: Home summary shows
   `Rp •.•••.•••` (one dot per digit) until the eye pill is tapped; memory only, hidden again on app start,
   on leaving the screen and in the background; both layers mounted and cross-faded (240 ms, 4 pt drift);
   screen readers hear "hidden". Lists and charts are not hidden (they need a tap to reach).
7. **The bell (in-app history, no OS notifications):** red dot until opened; rows store `kind` + `params` and
   are written out in the current language when shown (§6.5). Since 0.5.0 the history is online, one per
   account; "seen" and the recap markers stay on the device. Checked at launch and when the app comes back.
   - **"September recap"** at the start of a period: spent · income · left (only "Spent X" when there was no
     income), count, top 3 categories, **biggest purchase** (its note, else its category), and **"Higher /
     Lower than usual: …"** for top categories at ≥ 1.25× / ≤ 0.75× their average over the 3 periods before
     (only when all 3 have data). Nothing for an empty period.
   - **"Tanggal tua is here"** (since 0.3.0): once per period, in its last **7 days** (today counted): "7 days
     left until November 2026 ends. You have Rp 1.400.000 left, about Rp 200.000 a day." Only when the
     period has income and something left — never bad news.
   - **"Your 2026 in TangTu"** (since 0.3.0): once, in the first two periods of the new year (keys -01, -02):
     the year's periods (YYYY-01…-12, so the start day applies) — spent, income, count, top 3 categories,
     biggest month, quietest month (when two months had spending), biggest purchase. "Once" is a device
     marker (`lastYearRecap`), not the bell's history, which is trimmed after 60 days.
   - **Changing the start day** (in Settings or by a restore) never writes a recap at once: the period just
     before now under the new start day counts as handled, and the next boundary under the new rule brings
     the next recap. Dedupe keys of recaps and "tanggal tua" carry the start day (`recap:<day>:<key>`), since
     the same key means other dates under another start day.
   - Past the income, the recap's first line reads "Spent X · income Y · Z more than your income" (as on
     Home), never a minus.
   - **"Backup restored"**, **"Restore undone"**, **"What's new in x.y.z"**.
   - **A shared subscription's bill** (0.11.0, kind `share_due`): once its billing day has come and someone hasn't
     paid, "Spotify Premium Family · bill 12 Dec" / "Not paid yet: Budi (3 months), Sari (1 month)"; once per
     subscription per billed month (`share:<id>:<YYYY-MM>`). Tapping it opens the subscription, not a sheet.
   - **Card bills recorded** (0.15.0, kind `card_recorded`): "Recorded on Kartu kredit" / "Gym Rp 350.000 (1 Dec),
     iCloud Rp 15.000 (3 Dec)", one message per card each time some are recorded (the card's name as it was then).
     Tapping it opens the card.
   - On the last day of a period "tanggal tua" reads "Last day of November 2026: you have Rp X left." (0.8.1): "about
     X a day" would only repeat what's left.
   - **The detail sheet** (0.8.1, owner's choice of five designs, option B) shows figures, not a paragraph: number
     tiles like Home's summary card (Spent in the money colour, Income in `success`, "Left" or a muted "More than
     your income", Transactions; the font steps down to fit a tile), the top categories as bars like Charts (badge,
     amount, % of spending), the biggest purchase in a card with its category badge, "Higher / Lower than usual"
     as chips, and the period labelled at the bottom ("Month: 1 Oct – 31 Oct"). "Tanggal tua": Left and About per
     day (not on the last day) and a bar of how far the period has gone ("5 days left", "Last day"). The year
     recap: Spent, Income, Biggest month, Quietest month, bars, biggest purchase, the count. "Backup restored":
     categories and transactions, the backup's date and, highlighted, the date it can be undone until. Badges use
     the category as it is now (archived too), else its template's look. What's new opens its own page as
     before. Built by `activityDetail` (pure, tested) and drawn by `ActivityDetailView`.
   - Not in the bell, on purpose (§5): budget alerts, streaks, "you haven't logged today", backup reminders.
8. **Pull to refresh** on lists: Home, Patungan and Tagihan (the last two since 0.14.1).
9. **Loading** (0.14.1): until a screen's first read arrives it shows plain cards with two `track` bars
   (`LoadingCards`, no shimmer), never an empty screen or a summary of zeros. Later reads keep what is shown.
10. **A search that finds nothing** says so and offers the next step when a filter narrows it: "Search all
    time", "Every category" (0.14.1).
11. **Screen readers** (0.14.1): screen, sheet and section titles are headings; a transaction row offers Again,
    Edit and Delete as its actions (the swipe can't be done with VoiceOver or TalkBack); an unread bell
    message starts with "New".

---

## 9. Charts (the reason the app exists)

General (TracKar's trend-chart rules): zero baseline; thin bars with 4 pt rounded ends; recessive grid
(`border`); **no number on every mark** — one line above the chart states the answer; **tap a mark** to
select it and update that line; the selected mark is highlighted by colour **and** bold label; every mark
is a button with a full spoken label (the screen-reader table view); never a dual axis, never a rainbow.
**Single hue:** bars use `accent` (selected) and `outline` (others), so the charts need no categorical palette.

1. **Where did it go — ranked category bars (primary).** One row per expense category, largest first:
   **icon badge · name · bar (`accent`) · amount · % of spent**. Top 7 + **"Other"** (the rest folded, tap
   to expand). Tap a row → `category/[id]`. Above: "Food & Drinks is 34% of this month".
2. **Is this month worse — trend.** "Spent, last 6 periods" — TracKar's `EarningsTrend` reused as
   `SpendTrend`: chosen period `accent`, others `outline`; line above "Rp 240.000 more than Sep" / "less
   than" / current period "So far · Sep ended at Rp …". Starts at the first period with data; with fewer
   than 2 periods, show a one-line hint instead of hiding silently. Tap a bar → switch period.
3. **Which days — daily spend.** A bar per day of the period (today outlined), a thin dashed average line
   labelled "avg Rp 85.000". Tap a day → `day/[date]`.

Later (owner decides): income vs spent per period (two series → legend + direct labels + a validated palette).

---

## 10. Versioning, What's new & release process (TracKar's rules, made strict)

These rules are **binding**. Every change that reaches `master` is a release with a version that follows them.

### 10.1 Three numbers — do not confuse them

| Number | Where | Rule |
|---|---|---|
| **Version** `MAJOR.MINOR.PATCH` | `app.json` `expo.version`, `package.json` `version`, both `version` fields at the top of `package-lock.json` — **all must match** | Semantic, §10.2. Shown to the user (About, What's new). |
| **versionCode** (Android build number) | EAS remote counter (`appVersionSource: "remote"`, `autoIncrement`) | Automatic. **Never edit by hand.** |
| **Schema version** | Supabase migrations (`supabase/migrations/`, since 0.5.0; before: `PRAGMA user_version`), backup `format` / `schemaVersion` | Goes up only with a new migration. Separate from the app version. |

### 10.2 What each part means for TangTu ([Semantic Versioning 2.0.0](https://semver.org))

- **PATCH** (`x.y.Z`) — bug fixes, wording and translation fixes, visual polish, performance,
  dependency/SDK patch bumps. **No new capability, and no number on screen changes meaning.**
- **MINOR** (`x.Y.0`) — a new capability (screen, setting, chart, category template, bell
  message, icon/branding change), **or** a change to what an existing number or behaviour means (e.g. how a
  period or a total is counted), **or** a removed feature. Saved data and older backups stay readable.
- **MAJOR** (`X.0.0`) — older backups or stored data can no longer be restored/read as they were, or the
  app's purpose or platform changes. Data safety (§11) means this should almost never happen.
- Resetting: a MINOR bump sets PATCH to 0 (`0.3.4 → 0.4.0`); a MAJOR bump sets both to 0 (`1.7.2 → 2.0.0`).
- One release = one version. Several changes ship together under **the highest bump among them** (a fix
  plus a feature → MINOR). A version that has been merged to `master` is never reused or changed.

**`0.x` — before the first user.** `0.y.z` versions are for the owner's own phone. The same PATCH/MINOR
rules apply; MAJOR stays `0`, so a change that would be MAJOR becomes MINOR (and must still keep old
backups restorable, §11). **`1.0.0`** is the first APK given to anyone else, after the §15 checklist.
From then on MAJOR applies normally.

**Claude must push back.** If the owner proposes a number that doesn't fit the content — a feature under
a PATCH, a MAJOR for polish, `1.0.0` before the §15 checklist — say so, give the right number and a
one-line reason, then follow the owner's decision if they insist. Also point out when a release is split
wrongly (a feature hidden inside a patch).

### 10.3 Git: branches, tags, commit messages

*Origin: the owner asked for a branch per version merged into `master`, and English commit messages in the
style of the release notes; the details below (fast-forward, tags, message layout) were written by Claude
for 0.1.0, modelled on TracKar. The owner later ruled out attribution lines.*

- **Remote:** `origin` = `https://github.com/DaveHerlambang/TangTu`. **`master`** holds released versions
  only; every commit on it belongs to a finished version.
- **One branch per version:** `release/x.y.z` (e.g. `release/0.2.0`), created from `master` when work on
  that version starts. All work for the version happens there. Release branches are kept after merging.
- **Merge:** fast-forward `release/x.y.z` into `master` (`git merge --ff-only`), so `master` stays linear.
- **Tag:** each merged version gets an annotated tag **`vX.Y.Z`** on `master`
  (`git tag -a v0.2.0 -m "TangTu 0.2.0"`). The tag is how a version is found later.
- **Commit messages are in English.**
  - The **release commit** (the last commit on the branch, the one tagged): title `TangTu x.y.z`, a blank
    line, the release's one-sentence summary (the English `summary` from `releaseNotes.ts`), then the
    sections that apply — `NEW`, `CHANGED`, `FIXED`, `REMOVED`, `UNDER THE HOOD` — as `- ` bullets
    written for the owner (what changed for the user, not which files), same headings as `CHANGELOG.md`.
    Only this release's changes. **No `Co-Authored-By` or other attribution lines** (owner, 2026-11-22):
    the message ends with the last bullet.
  - Any **earlier commits on the branch**: one short imperative line (`Add budget per category`), body optional.
- **Never push without the owner asking.** Propose the commit message first.

### 10.4 What's new

Every release adds a user-facing entry to `src/constants/releaseNotes.ts` (New / Improved / Fixed, plain
words, no technical details) **in English and Indonesian**, shown on the What's new page in the app's
language and announced in the bell. `CHANGELOG.md` is the developer-facing record, with the heading
`## x.y.z — YYYY-MM-DD` (the release date, same as in `releaseNotes.ts`).

### 10.5 Release checklist (in this order)

1. `git switch -c release/x.y.z master`.
2. Build it; update **`docs/SPEC.md`** (whatever changed + a §16 log line), **`CHANGELOG.md`** and
   **`src/constants/releaseNotes.ts`**.
3. Pick the version by §10.2 and bump `app.json`, `package.json`, then re-sync the lockfile:
   `npx --yes npm@10.9.8 install --package-lock-only`.
4. All green: `npm run typecheck`, `npm test`, `npx expo lint`, `npx expo-doctor`,
   `npx --yes npm@10.9.8 ci --dry-run --include=dev`, `npx expo export --platform android`; the exported
   bundle contains no dev tools (no mock data, no dev gear) and no secret key (no match for
   `sb_secret_[A-Za-z0-9]{20,}`; supabase-js itself carries the bare prefix, which Hermes' string table can run
   into the next string, e.g. `sb_secret__makeTemplateObject`); `.env` is not in git.
   - A release with a new migration: there is no development project (§14.15), so the migration reaches the real
     data when `master` is pushed. Before that, the owner exports a backup; the migration must already pass the
     PGlite tests; after the push, run `npm run test:live` (test accounts only) before installing the build. Say in `CHANGELOG.md` and the README that self-hosters must run
     `supabase db push` (or have the GitHub integration on) before updating.
5. Propose the release commit message (§10.3). The owner decides.
6. On the owner's go-ahead: commit, `git push -u origin release/x.y.z`, `git switch master`,
   `git merge --ff-only release/x.y.z`, `git tag -a vX.Y.Z -m "TangTu x.y.z"`,
   `git push origin master vX.Y.Z`.
7. APK only when asked: `npx eas-cli@latest build -p android --profile preview`; report the link.

---

## 11. Data safety & backup (TracKar's design, proven)

- **Since 0.5.0 the data lives in the user's Supabase project.** Migrations in `supabase/migrations/` are
  append-only (never edit one that shipped); every schema or preference change keeps old backups restorable.
  Since 0.13.0 the app keeps backups in that same database (below); a JSON file is still the copy outside it.
  Supabase's own backups (the free plan has none to restore from) aren't counted on.
- **Backup = JSON**: all of the signed-in account's categories and transactions + preferences, through the
  share sheet (Drive, Files…). Still **`format: 1`**, the same shape as 0.1.0–0.4.x (no `user_id` in the
  file): every older backup restores, and a backup from the online version restores into another account.
  `schemaVersion` is **4** since 0.5.0 (UUID ids; 3 had whole-number ids): the offline version refuses a 0.5.0
  file as "from a newer version" instead of failing halfway, and 0.5.0 reads 1–4. **5** since 0.7.0: the file adds
  `Wallets` and `Moves` tables and `wallet_id` on transactions (`is_main` as 1/0, like every flag); 0.6.x refuses
  it as newer, and 0.7.0 reads 1–5 — an older file puts everything in the main wallet. A move's amount must be a
  positive whole number between two different wallets of the file, a wallet's starting balance a whole number ≥ 0.
  **6** since 0.11.0: the file adds `Shares`, `ShareMembers` and `ShareAmounts` and `share_member_id` /
  `share_months` on transactions (a payment keeps pointing at its member under the new ids); 0.7.x–0.10.x refuse it
  as newer (they would drop the shares), and 0.11.0 reads 1–6 — an older file restores with no shares. A price and
  every amount must be a positive whole number; a file with only a shared subscription is not empty. Shares are not
  money that moved, so they are not in the total checked below. **7** since 0.14.0: the file adds `Bills` and
  `bill_id` / `bill_due` on transactions (a payment keeps pointing at its bill and day under the new ids); 0.11.x–
  0.13.x refuse it as newer (they would drop the bills), and 0.14.0 reads 1–7 — an older file restores with no bills.
  A bill of its own needs an amount that is a positive whole number, every bill a first due day (`YYYY-MM-DD`), every
  payment its due day; a file with only bills is not empty. The backup's summary and the review before a restore
  count the bills too.
- **Data from the offline version moves online by itself being offered:** 0.5.0 still opens the old
  `tangtu.db` on an Android phone (read only, never changed or deleted). Signed in to an account with no data,
  the app offers "Move it to this account" (the same all-or-nothing restore); the old file stays as it was.
  Exporting a backup in 0.4.x and restoring it in 0.5.0 works too.
  Until 0.12.x Settings asked **"Did you save the backup?"** after an export (Android can't tell "saved" from
  "cancelled") and showed "Last backup: 12 days ago" from that answer (device marker `lastBackupAt`). Since 0.13.0
  "Last" is the newest backup in the Database; the question is gone and the marker is no longer shown.
- **In the web app (0.6.0)** the file goes to the browser's share sheet where it can share files (the iPhone:
  Save to Files, Drive…), else it downloads; the same question follows. Restore picks the file with the
  browser's file chooser (cancelling it frees the button). The safety copy lives in that browser's IndexedDB,
  for the same 7 days, and goes on sign-out like on the phone.
- **Backups in the Database (0.13.0, owner 2026-12-13: "backup harus di Database"; option B of three mockups).**
  Table `backups` (§3); a saved backup is the same JSON as a file, so it restores through the same checks and
  `replace_all_data`, and can be saved as a file exactly as it was. The UI says **Database**, never Supabase (owner).
  - Settings → Your data → **Backup** opens `backups`: **Back up now to the Database**; "Pick a backup", the list
    newest first (date and time, "Automatic" / "Before a restore", transactions and categories, age), one picked
    with a round selector (the newest at first); a bar at the bottom: delete, **Save JSON** (that backup as a file),
    **Restore…**. **Use a JSON file**: restore from a file, or save the data now as a file.
  - **Always asks first** (owner): "Back up now" reads the data and shows what will be saved (transactions,
    categories, wallets and moves, shared subscriptions and payments, settings) and that the backup lives in the
    same Database as the data: if the Database is lost, the backup goes with it, so save a JSON file now and then.
    A restore, of a saved backup or a file, opens **Check first** (`backup/restore`): each kind of row now and after,
    the transactions recorded after the backup that will be gone, that the current data is backed up first and Undo
    restore's date, and an **"I understand…"** tick before the button works.
  - **Kept 60 days** (owner): `save_backup` removes the account's backups older than that in the same call that
    saves a new one, so the list never empties by itself.
  - **Automatic every 14 days** (owner: "2 minggu sekali"): on sign-in and on coming back to the app (at most once
    an hour), when the newest backup is 14 days old or there is none, and the account holds something, one is saved
    without a question (§1: nothing nags) and a calm toast says so; it is "Automatic" in the list. Offline, or a
    database without the migration: tried again later. The owner's "always warn before a backup or a restore" is
    read as: everything the user starts asks first; the automatic backup says so afterwards.
  - **Before every restore** the current data is saved as a backup of kind `before_restore` (besides the device
    safety copy and Undo restore below, unchanged); if it can't be saved, nothing is replaced.
  - **Delete** asks first, then Undo puts the same backup back (its id and date).
  - A database without the 0.13.0 migration: `backup.notReady` ("…doesn't have this version's update yet"),
    nothing changed. That includes a file restore, which needs its copy in the Database first.
- **Restore** treats files as untrusted: reject non-app files, newer schemas, damaged tables, empty
  backups and (since 0.4.1) any transaction whose `amount` isn't a positive whole number or whose
  `occurred_at` isn't an ISO date, (since 0.8.0) an amount JSON can't hold exactly, or a file whose amounts and
  starting balances add up past Rp 9.007 triliun (§3) — a currency other than IDR from 0.1.x is still accepted; apply only
  known, valid preferences; map columns by name.
- The export file and the picked file are temporary copies of all the data in the app's cache: the picked
  copy is deleted once read; older export files are deleted at the next export (the newest stays, since the
  app it was shared with may still be reading it).
- A restore replaces **only the signed-in account's** data, in one database call (§3), all-or-nothing.
- **Safety copy + Undo restore** for 7 days: the current online data is downloaded into
  `pre-restore-backup.json` in the document directory and verified before anything is replaced; refuse the
  restore if it can't be written.
- **Preferences follow the account** (0.9.0, owner: on the iPhone, removing the Home Screen icon and adding it
  again wiped the theme and the start day, which lived only on the device). The theme, language, start day and
  "count moves" are saved in the signed-in user's metadata in the account's own Supabase project
  (`auth.updateUser`, key `tangtu_prefs`: the four values and when they were changed; no table, no migration; only
  the user can change their own metadata). On sign-in and whenever the app comes back, the newer side wins: a
  device that never changed its own takes the account's, an account without any takes the device's, and a change
  on the device is saved at once (0.9.1; one save at a time, the latest values right after; again when the app goes
  to the background if one is still pending). Offline, nothing breaks: the device's change stays the newer one and
  goes up on the next open. The account's copy is validated like a backup's (`sanitizePrefs`). Not synced: the dev
  tools switch, and the last email (the sign-in screen needs it before anyone is signed in), so the sign-in screen
  itself shows the default theme until signing in. The session stays on the device, so a reinstalled app asks to
  sign in again. Device marker `prefsUpdatedAt` (cleared on sign-out, so the next account's own preferences win).
  `utils/prefsSync.ts` (pure, tested), `db/prefsRepository.ts`, `hooks/usePrefsSync.ts`.
- Device markers (last backup, bell seen, last recap) never travel in backups, and are cleared on sign-out; so
  is the safety copy, so "Undo restore" can never put one account's data into the next one signed in.
- The session lives on the device (§2); signing out removes it.

---

## 12. Engineering rules

- Routes only in `src/app/`; `@/` → `src/`; **all data access** (Supabase queries and database function calls)
  in `src/db/*Repository.ts`, with the client made in one file; screens never call Supabase directly and read
  through `useDbQuery` (re-runs on focus and on a `dataVersion` bump after writes).
- **Secrets:** only the publishable key is in the app; `.env` is git-ignored; the secret key is never in the
  repo, the app or a build. Row level security is the security boundary: every table has it (§3).
- Strict TypeScript; never import `Pressable` (use `Touchable`); keyboard via `react-native-keyboard-controller`.
- **Icons are Ionicons**, with one exception since 0.11.0: the service logos in `src/brands/` (§7.5), third-party
  trademarks kept in that one folder with their `NOTICE.md`. No other image icons, no emoji.
- **A screen opens once:** every screen on the root stack is declared in `src/app/_layout.tsx` with
  `dangerouslySingular`, so a double tap (or a slow phone) brings the open screen forward instead of stacking a
  copy. `true` keys a screen by its path (`[id]`, `[date]`); a screen keyed by a query parameter
  (`category/edit` by `id`, `whats-new` by `version`) passes a function. A test checks every route is declared
  and singular; no debounce timers.
- **Formatting:** `.prettierrc` (single quotes, width 150, trailing commas, `endOfLine: auto` because git turns
  files into CRLF on Windows) — `npx prettier --check <files>`. Format what you touch only when the file was
  already clean; a few files aren't, and mass-formatting them would bury real changes.
- **Errors the user sees** are always words from the dictionaries: a `DomainError` explains itself; anything
  else shows a plain "try again" message, never its technical text.
- **Every user-visible string goes through `t()`** (§6.5); a test fails on string literals rendered in components.
- **Dev tools touch real data since 0.5.0:** "Nuke" and "Mock data" replace the signed-in account's data, so
  they confirm first and are only ever used signed in to a **test account** (§14.15), never the owner's own.
- **Dev tools only behind `__DEV__`** (guarded `require`): gear with "Nuke database" and
  **"Mock data · 6 months / 1 year"** (deterministic, replaces everything; realistic spending per category,
  a few big months and quiet months, salary on the start day). Verify release bundles don't contain them.
- **Live check (optional, since 0.5.0):** `npm run test:live` runs the repositories against the development
  project with two accounts (`.env.test.local`, git-ignored; it empties both): embedding, paging past 1000 rows,
  Undo upserts, the database functions, RLS through PostgREST. Run it after a migration or a data-layer change.
- **Tests since 0.5.0:** pure logic (totals, periods, backup validation, recap builders over rows, category
  name rules, bell text) runs in Node with no server. The migrations themselves (schema, constraints, row level
  security between two accounts, `replace_all_data` with its new ids) run in Node too, on PGlite (Postgres in
  WebAssembly, a dev dependency — no Docker), with Supabase's `auth.uid()` stubbed. Database rules (schema, row level security between two accounts,
  `replace_all_data`) are tested against a local Supabase (`supabase start`, needs Docker) — not used (§14.14): checked with `npm run test:live` on test accounts.
- **Tests kept in the repo** (`scripts/` or `__tests__/`), until 0.5.0 run against real SQLite (`node:sqlite` + Node
  type stripping): totals, period bucketing (start days 1/25/31), archive rules, most-used ordering,
  backup validation, migrations from every older schema, contrast of every theme token and tint, month/weekday
  tables in both languages, template categories following the language until renamed.
- Done = `tsc --noEmit`, `expo lint`, `expo-doctor`, `expo export` green.
- Commit/push only when the owner asks; propose a patch-notes style commit message first.

---

## 13. Build order (each phase ends with something usable)

1. **Setup & design system:** §0 steps 1–8; three themes, splash, **i18n (EN | ID) from the first screen**
   (retrofitting later is expensive), Settings → Theme and Language, contrast test.
2. **Categories:** tables, templates (§7.3), badge component, manage screen with editor, icon picker and tints.
3. **Core loop:** add/edit/delete with number pad, quick amounts, most-used grid, Undo; Home with period
   switcher, summary card and day-grouped list; FAB hide-on-scroll; swipe actions incl. **Again**.
4. **Charts:** ranked bars, trend (hint when < 2 periods), daily; category and day screens.
5. **Safety:** backup/restore, safety copy + undo restore, last backup; mock-data dev tool.
6. **Polish:** eye, search + filters, period start day, bell + period recap, What's new, release APK.
7. *(Owner decides)* ~~app icon~~ (done in 0.6.5, §6.4), budgets per category (calm ring like TracKar's content goal), recurring
   transactions, wallets (Cash / Bank / E-wallet) with transfers, app lock.
8. **Go online (0.5.0):** Supabase schema + row level security migrations, client and config, sign-in /
   sign-out, repositories over Supabase, restore through one database function (new ids, `format: 1`), moving
   the offline version's data,
   calm no-connection states, the README's self-hosting guide (§0.4), `allowBackup: false` (§14.16).
9. **Web app + PWA (after 8; built in 0.6.0, §16):** Expo web export deployed to Vercel, manifest + service worker, backup as a
   download / file picker on the web, checked on the owner's iPhone from the Home Screen. **Wide screens use
   layout E, "Buku kas"** (owner, 2026-11-26, from five proposals on a Claude canvas): a quick-entry row on top
   (Expense | Income · amount · category · note · day · Save, all by keyboard: Tab between fields, Enter saves
   and returns to the amount), a table of transactions below with the search filters (dates, categories)
   always visible on the left, and totals in one line above. Narrow screens (the iPhone) keep the phone
   layout. **On-screen keyboard (0.10.2):** react-native-keyboard-controller does nothing in a browser, so
   `src/platform/keyboardViewport.web.ts` sizes `html`, `body` and `#root` to `visualViewport.height` while a
   keyboard covers more than 120 px of the page (not while pinch-zoomed) and undoes Safari's pan; every screen then
   lays out above the keyboard and its toolbar, whatever their height, and the add form's bottom bar drops its
   safe-area padding (`useKeyboardFitted`). With the keyboard closed the page is 100dvh again. **0.11.1, every other
   field:** undoing Safari's pan left a field in the middle of a scrolling screen (a wallet's starting balance, a
   category's name, a member's amount, the sign-in password) in the part of the scroll area the shrunk page cuts off,
   behind the keyboard. Once the page is fitted, the focused text field is scrolled into the visible part by hand
   (`fieldScrollDelta`, pure and tested, run on focus at 60, 250 and 600 ms and whenever the visible height changes:
   the keyboard's slide, the toolbar coming and going between fields). The bottom sheets (search by icon, and the
   rest) are fixed layers that Safari keeps at the bottom of the full-height page, so they lift by what the keyboard
   covers (`useKeyboardInset`, `keyboardInset`) and drop their safe-area padding meanwhile.

---

## 14. Decisions for the owner (ask before building the affected part)

Answered 2026-11-18:
1. **Currency: rupiah only** (owner, 2026-11-22, replacing the 2026-11-18 decision of five selectable currencies):
   - Transactions in another currency weren't in the totals, and no offline app can convert them correctly
     (rates change daily), so the gap could only grow. **0.2.0 removed** the currency choice on the
     add/edit screen and the default currency in Settings; every new transaction is **IDR**, and every total,
     chart and recap counts IDR.
   - Data stays safe: the `currency` column stays; `money.ts` still formats the old five currencies, so a
     transaction logged in 0.1.x in another currency still shows in its own format, is listed as "not in
     totals", keeps its currency when edited, and 0.1.x backups restore (their `defaultCurrency` preference
     is ignored).
   - Later, if wanted: "paid in a foreign currency" with the rupiah amount actually charged typed in (rate
     fixed at that moment) — not scheduled.
2. **Default period start day: 1** (calendar months; the UI says "month" / "bulan").
3. **Wallets: later** (phase 7). → **Built in 0.7.0** (owner, 2026-11-29; see 17–22 below).
4. **Income tracked in v1** (Expense | Income; left = income − spent).
6. **In-app number pad** for the amount (§4); since 0.2.0 it opens only when the amount is tapped.

5. **Categories: the §7.3 list as written, but as templates, not created automatically.** Colour is one of
   the 8 preset tints (changeable), icon changeable; template names follow the language until renamed.
8. **Contrast: keep TracKar's exact values.** §6.1 checks meaningful text on `surface`, `background` **and**
   `track`; TracKar only checks `surface`, and four TracKar values miss the stricter rule. The owner chose to
   keep them; the contrast test lists them as accepted exceptions (pinned, so any further drop still fails).
   For reference, the one-step-darker values that would pass:

   | Theme · pair | Now | Would pass | Then |
   |---|---|---|---|
   | Cherry Blossom `textMuted` on `track` | `#7A6570` 4.47:1 | `#79646F` | 4.54:1 |
   | Cherry Blossom `success` on `track` | `#357A4B` 4.35:1 | `#347749` | 4.52:1 |
   | Cherry Blossom `danger` on `track` | `#C33F55` 4.21:1 | `#BB3C52` | 4.52:1 |
   | Light `outline` on `background` | `#8E94A3` 2.83:1 | `#898F9D` | 3.02:1 |

Answered 2026-11-26 (going online):
9. **TangTu goes online with Supabase**; it is no longer an offline app. A change of purpose is MAJOR, which
   under `0.x` becomes MINOR: **0.5.0** (§10.2). Old backups stay restorable (§11).
10. **Everyone runs their own Supabase project** (§0.4); sign-up off, accounts added in the dashboard. Nobody
    hosts other people's data.
11. **Online only at first**; an offline mode may come later.
12. **iPhone through the web app / PWA** (phase 9, after going online); Android users build the APK.

13. **No password reset in the app for now** (owner, 2026-11-26): a password is reset from the dashboard.
14. **No Docker** (owner, 2026-11-26): the row level security and restore rules are checked with
    `npm run test:live` on two test accounts (15); the results go in §16 for each release that touches them.
15. **One Supabase project, no development project** (owner, 2026-11-26, reversing "a separate project" the
    same day): testing happens in the owner's `tangtu` project. Separation is by account instead: two test
    accounts (an email with "test" in it, e.g. `you+test-a@gmail.com`) for `npm run test:live`, which refuses
    any other email because it empties both; mock data and Nuke only while signed in to a test account. The
    cost: a new migration meets the real data with no rehearsal, so a backup comes first (§10).
16. **S1 — Android auto-backup off** (owner, 2026-11-26): `allowBackup: false`, since the phone now keeps only
    preferences and the session, and the session must not land in a Google Drive backup.

Answered 2026-11-29 (wallets, 0.7.0):
17. **Wallet / Dompet** is the name ("Account" is the sign-in). One account, several wallets; a main one the app
    opens on; **All wallets** chosen at the bottom of the list.
18. **Moving money** is the third kind (Expense | Income | Move) with From / swap / To, plus a "Move money"
    shortcut — not a transfer form.
19. **Moves aren't counted** as spending or income by default; **Count moves** is a setting (§5). Owner: counting
    them would make the monthly numbers lie, so it's a tweak, off.
20. **Starting balance required**, 0 allowed, with the day it counts from.
21. A wallet with transactions is **archived**, never deleted; charts follow the shown wallet.
22. Phone: the wallet picker is a vertical sheet. Web: balances hidden by default behind the eye, which reveals
    only the shown wallet (every one on All wallets).

Still open:
7. ~~App icon artwork~~ (0.6.5, §6.4); *(later)* final name check before any public release.

---

## 15. Acceptance checklist for v1.0.0

- [ ] A purchase is logged in ≤ 5 seconds from Home.
- [ ] Every category is recognisable by its badge; all 8 tints pass contrast in every theme.
- [ ] Spent / income / left agree on Home, Charts and category screens for any period and start day.
- [ ] Archived categories leave the pickers but stay correct in history and charts.
- [ ] Large font (1.3×) clips nothing — checked in **both languages**; the eye hides and re-hides as specified.
- [ ] Every screen, dialog, toast and screen-reader label exists in English and Indonesian; switching
  language applies at once; untouched template categories and bell messages follow it.
- [ ] Every destructive action confirms and/or offers Undo; backup → uninstall → restore brings everything back.
- [ ] Release APK has no dev tools and no TracKar leftovers; `tsc`, lint, `expo-doctor`, export are green.
- [ ] A second account in the same project sees none of the first account's data.
- [ ] No connection or a paused project: a calm message, and nothing typed is lost.
- [ ] A backup from 0.4.x restores into the online version with everything intact.
- [ ] The release bundle and the repo contain no secret key; a new self-hoster can follow §0.4 alone.

---

## 16. Decisions & build log

**2026-11-18 — phase 1 (setup & design system)**
- Created with `create-expo-app` on **Expo SDK 58** (newest stable; TracKar is on 57): React Native 0.88,
  React 19.3, Reanimated 4.7, **gesture-handler 3.3** (TracKar: 2.32 — the swipe and drag components compile,
  but are only exercised from phase 3). Template example code, its `@expo/ui`, `expo-image`, `expo-symbols`,
  `expo-glass-effect`, `expo-device` and `expo-web-browser` packages, and the React Compiler flag removed
  (TracKar doesn't use it).
- RN 0.88 changed ref types: copied components use `HostInstance` / `TextInputInstance` as ref types.
- Owner answers to §14 recorded there.
- **Copied later, in their phase** (they need tables that don't exist yet): `services/backup.ts` and
  `dev/mockData.ts` (phase 5), `EarningsTrend` → `SpendTrend` (phase 4), `NotificationBell` + the
  Activity table (phase 6). The dev gear has only "Nuke database" until mock data exists.
  `MIGRATIONS` is empty; phase 2 adds the first migration (Categories).
- Themes: `label` removed from the theme objects (names come from the dictionaries); tints added as
  `theme.tints[key] = { fill, ink }`.
- i18n: flat typed dictionaries (`src/i18n/en.ts`, `id.ts satisfies Messages`), `useT()` → `{ t, tp, lang }`,
  `{Name}` in a string fills the capitalised value of `name` (for Indonesian sentences that start with
  "bulan"/"periode"). Plural keys are `<base>.one` / `<base>.other`. "Follow phone" also treats the legacy
  `in` code as Indonesian.
- The period Home and Charts show is shared in the store (`selectedPeriod`, in memory, `null` = current).
- Splash wordmark is 46 pt (TracKar's splash size) in `primaryText`, rather than the 26 pt `display` variant.
- Tests live in `__tests__/` and run under plain Node (`npm test`); a resolve hook maps `@/` and
  extensionless imports. `__tests__/tsconfig.json` adds Node types for the tests only.
- EAS: project `@daveherlambang/tangtu` created and linked (`extra.eas.projectId`
  `263a805b-dc47-406d-9fb1-ae94471d1511`), on the owner's go-ahead.
- Owner (2026-11-18): §7.3 kept as written but turned into **templates** — no categories are created on first
  launch; the user creates them, starting from a template or blank, and can change the icon and the tint
  (8 presets). Template names follow the language until renamed. `seed_key` renamed `template_key`.
- Owner (2026-11-18): contrast — keep TracKar's exact values; the four gaps are accepted exceptions (§14.8).

**2026-11-18 — phase 2 (categories)**
- Migration v1: `Categories` (§3). No seed rows. Icon and tint are validated in code, not by CHECKs, so new
  icons/tints never need a table rebuild; an unknown value reads as the fallback icon / `slate`.
- **Name uniqueness** (active, per kind) compares every name a category can show under: a typed name, or an
  untouched template's name in *both* languages — so "Makan & Minum" typed by hand clashes with an untouched
  Food & Drinks template category. Case- and space-insensitive. Archived categories free their name;
  restoring is refused while the name is taken.
- Typing a template's own name (either language) back into the field keeps `name = NULL`, so it keeps
  following the language.
- A category's kind is fixed after creation (changing it would flip its transactions between spent/income).
- Undo writes the exact previous row back (`putCategory`: same id, position, dates; never `INSERT OR REPLACE`).
- `categoryUsage` returns 0 until phase 3 adds Transactions; "Delete" on a used category will then offer
  Archive instead.
- Domain errors carry a code + params; screens show `error.<code>` in the current language.
- Icon names are in both dictionaries (`icon.*`): screen readers say them, and the icon search matches either
  language ("kopi" and "coffee" both find the cup).
- Editor is a modal route `category/edit` (`?id=` to edit, `?kind=` for new); `category/[id]` stays free for
  the category stats screen (phase 4). Manage screen: tap to edit, grip to drag (a Reorder mode since 0.10.0); archive/delete in the editor.
- Not yet checked on a device or emulator (none on the dev machine).

**2026-11-18 — phase 3 (core loop)**
- Migration v2: `Transactions` with a `currency` column (§14.1); `category_id` is `ON DELETE RESTRICT`.
  The transaction's kind must match its category's.
- Money lives in `src/utils/money.ts` (formats, number pad logic); `formatRupiah` and `CurrencyField` are
  gone (the pad replaces the text field).
- **Number pad:** bottom row is `000 · 0 · ⌫` for IDR/JPY and `. · 0 · ⌫` (`,` for EUR) for cents
  currencies; at most 2 decimals; long-press ⌫ clears. Quick amounts **replace** the amount: IDR
  10.000 · 20.000 · 50.000 · 100.000; USD/EUR/SGD 5 · 10 · 20 · 50; JPY 500 · 1,000 · 2,000 · 5,000.
  Switching currency keeps the typed digits (decimals dropped for IDR/JPY). The currency chip sits left
  of the amount.
- **Date:** the chosen day at the current clock time (new) or the original time (edit). Any day can be
  picked, future included.
- **"+ New"** on the category grid opens the category editor; the new category is selected on return.
  Editing a transaction whose category was archived keeps that category on its grid.
- **Again** logs the same kind, amount, currency, category and wallet, now, without the note (the wallet since 0.15.1;
  before, every copy went to the main wallet). Money back stays money back. Links to what the original paid (a share's
  months, a bill's day, a card's old debt) are not copied. From an archived wallet the copy goes to the main wallet.
- **One totals function** (`src/utils/summary.ts` `summarize`): spent / income / left, top category and
  daily average count the default currency only; `count` counts every transaction in the period. Daily
  average = spent ÷ days so far in the current period (all days of a past one).
- **Day headers** show that day's spending in the default currency, or `+income` when nothing was spent.
- Home summary: the three stats are not tappable yet (phase 4 gives them destinations). The eye hides
  every amount in the summary card, including the daily average.
- Swipe buttons: Again (track), Edit (primary), Delete (danger with `surface` text — white fails on Dark).
- Not yet checked on a device or emulator.

**2026-11-19 — phase 4 (charts, category and day screens)**
- Chart figures come from pure functions in `src/utils/summary.ts`, all built on `summarize`:
  `rankCategories` (top 7 + Other), `trendKeys` + `trendPoints` (the trend), `spendByDay` (daily bars).
  Tests check that trend points and the sum of the daily bars equal `summarize` for that period, for start
  days 1, 25 and 31.
- **Ranked bars:** bar length is relative to the largest category (the % gives the share of spent). "Other"
  is only used when it would hold **two or more** categories (with 8, all 8 are shown — folding one would
  only hide its name). Other currencies with spending show as "Not counted: $12.50 (other currencies)".
  The line above says "Food & Drinks is 34% of your spending this month" (or "in September 2026" for a
  past period). Shares are whole percentages; "<1%" for slivers.
- **Trend:** window = up to 6 periods ending at the shown period (or the current one when a future period
  is shown), starting at the period of the first transaction (TracKar's rule). Bars with 0 draw nothing.
  Comparisons use the short month name ("Rp 240.000 more than Sep"). Fewer than 2 periods → the hint card.
- **Daily bars:** the bar of the biggest day is `accent` and the line above names it ("Most on Sat, 11 Oct ·
  Rp 450.000"); other days `outline`; today has a `text`-coloured outline (a 3 pt stub when nothing was
  spent). The dashed average line is Home's **Daily average** (spent ÷ days so far in the current period),
  so the two never disagree. Day numbers under every 7th bar from the period's first day. Every bar is a
  button with a spoken label; future days can be opened too (future dates can be logged).
- **Category screen** (`category/[id]`): shares the selected period (arrows + trend taps switch it for Home
  and Charts too); total ("Spent in October 2026" / "Income in …" for an income category, in `success`),
  share of all spending/income, count, other currencies, archived note; the category's own trend (from its
  first transaction); its transactions by day with swipe/long-press actions; header pencil → editor. A
  deleted category shows "This category no longer exists."
- **Day screen** (`day/[date]`, local `YYYY-MM-DD`): title Today / Yesterday / "Mon, 6 Oct"; spent (display,
  `accent`), income, other currencies; rows with the same actions. An invalid date shows a message.
- **Home stats:** top category → `category/[id]`; daily average → Charts; transactions → scrolls to the first
  day of the list. Disabled when there's nothing to open.
- Amounts on Charts, the category and the day screens are not hidden by the eye (§8.6: charts and lists need
  a tap to reach).
- Fixed: `src/app/settings.tsx` had been saved double-encoded (UTF-8 read as Windows-1252), so the footer
  and the currency list showed "Â·". Re-decoded; no other file was affected.
- Not yet checked on a device or emulator (none on the dev machine): chart layout, the dashed line (SVG),
  tick placement, scroll-to-list, Indonesian at 1.3×.

**2026-11-19 — phase 5 (safety)**
- TracKar's backup design, split in two: `src/db/backupRepository.ts` (format, validation, all SQL; runs
  under the Node tests) and `src/services/backup.ts` (file, share sheet, document picker, safety copy,
  preferences).
- File: `{ app: "TangTu", format: 1, schemaVersion, exportedAt, prefs, tables: { Categories, Transactions } }`,
  every column of every row (each transaction keeps its `currency`). `app` is a fixed string, not
  `BRAND.name`, so renaming the app never orphans old backups. Prefs carried: theme, language, start day,
  default currency, dev-gear hidden. Device markers (last backup, bell, recap) never travel.
- Restore refuses: not a TangTu file · `format` or `schemaVersion` newer than the app · damaged (a table
  that isn't a list of flat rows, a non-numeric version, an unreadable date) · empty. The replacement is
  one exclusive transaction; any refused row (CHECK, missing category, a transaction whose kind differs
  from its category's, a row with no known column) rolls everything back as "damaged". Columns map by name;
  unknown ones are ignored. Preferences pass through `sanitizePrefs`. The shown period resets to the
  current one.
- Safety copy `pre-restore-backup.json` in the document directory, written and read back before anything
  is replaced (restore refused if that fails); none when there is nothing to protect. Undo is offered for
  7 days, in one step. If the restore itself fails the copy is removed (nothing changed, nothing to undo).
- Settings → **Your data**: Export backup ("Last backup: 12 days ago", only after "Yes, saved"), Restore from
  backup, Undo last restore (only while available, "Possible until 26 Nov 2026"); rows show a spinner
  while working and the others are disabled.
- The bell's "Backup restored" message (§8.7) waits for phase 6 (no Activity table yet); a toast says it.
- **Mock data** (`src/dev/mockData.ts`, dev gear only): 6 or 12 periods for the current start day; resets
  first; deterministic (seeded, same call on the same day = same data); 8 expense + 2 income template
  categories; daily food, workday transport, Saturday groceries, bills on the 5th day, weekend fun, a few
  shopping trips; a big month every 4th period, a quiet one now and then; salary on the start day with a
  raise 3 periods ago; yen in big months and a dollar subscription every 3rd period; nothing in the future.
  Written through `createTransaction`, so it obeys the same rules as the app. Since 0.11.2 it also builds three shared
  subscriptions (§4 Patungan) with ten members at different points and their payments (income in the main wallet).
- SDK 58: `File.write()` returns a promise (sync in SDK 57).
- Not yet checked on a device: the share sheet, the document picker, file writes, Indonesian at 1.3×.

**2026-11-19 — phase 6 (polish)**
- **Migration v3: `Activity`** as §3 describes (`kind`, `params` JSON, `dedupe_key`, `created_at`; `ref_type` /
  `ref_id` kept for later use). Kinds: `recap`, `restore`, `restore_undone`, `whats_new`. Text is written out
  when shown (`src/utils/activityText.ts`), so a row reads in whichever language is current; template
  category names in a recap follow the language too (each top category is stored as a snapshot: id, name,
  template key). Unknown kinds or unreadable params are skipped. History keeps the newest 50 rows, at most
  60 days. Not backed up; cleared inside the restore transaction; the restore then writes "Backup restored"
  (with "undo until …" when a safety copy was kept), Undo restore writes "Restore undone".
- **Recap:** when a new period has started, the previous one's spent · income · left, count and top 3
  categories (from `summarize`, default currency at the time), once per period (`lastRecapPeriod` marker,
  set before writing); none for a period with nothing logged. Checked at launch and on return to the
  foreground. Detail sheet → "Open charts" (Charts opens on that period).
- **What's new:** `src/constants/releaseNotes.ts` with `{ version, date, en, id }` (§6.5); a test checks the
  first entry equals the app version (`app.json` = `package.json`), the order, the dates, and that both
  languages have the same sections. Page `whats-new` (TracKar's version stepper and series sheet), opened
  from Settings → About and from the bell. The first launch of a new version writes it to the bell, except
  on a fresh install with no data.
- **Bell** on Home (TracKar's: red dot until opened; "New" rows outlined while you're on the screen).
- **Search** (`search`, magnifier on Home's header next to the bell and settings): note `LIKE` (wildcards
  escaped) or category name, matched in JS against every name the category can show (both languages for an
  untouched template), plus multi-select category chips (every category with transactions, archived ones
  dimmed). All time, newest first, max 200, grouped by day; same row actions as Home. The line above: count ·
  spent in the default currency (`totalsByCurrency`, which `summarize` now builds on).
- **Start day:** Settings → Tracking → "Month starts on · Day 25" → a 1–31 grid whose hint says history is
  regrouped at once and nothing changes; 29–31 clamp. Picking a new day resets the shown period to the
  current one.
- `TextField` gained a `trailing` slot (search's clear button).
- **Release APK not built yet:** waiting for the owner (version number and go-ahead for an EAS build).
- Not yet checked on a device: all phase 6 screens, the keyboard on search, Indonesian at 1.3×.

**2026-11-22 — release 0.1.0**
- Owner: version rules written out as binding (§10): semantic versioning with `0.x` until the first user,
  one `release/x.y.z` branch per version, fast-forward into `master`, annotated tag `vX.Y.Z`, English
  patch-notes release commits. Remote `origin` = `https://github.com/DaveHerlambang/TangTu`.
- Phases 1–6 released as **0.1.0** (dated 2026-11-22 in `CHANGELOG.md` and `releaseNotes.ts`); first push.

**2026-11-22 — release 0.1.1 (PATCH)**
- Owner (on the phone): typing a note on the add/edit screen, the keyboard covered the note field. The form
  scrolled in a plain `ScrollView`; it is now a `KeyboardAwareScrollView` whose `bottomOffset` clears the Save
  bar that rides on the keyboard (`NOTE_CLEARANCE` = bar padding + `BUTTON_HEIGHT.md` + air).
- Owner: Language "Follow phone" / "Ikuti HP" renamed **"System default" / "Default sistem"** (the wording
  Android and most apps use). Same behaviour.

**2026-11-22 — release 0.2.0 (MINOR: a feature removed)**
- Owner: **rupiah only** (§14.1 rewritten). Removed: the currency chip and sheet on the add/edit screen, Settings →
  Currency with its warning, `defaultCurrency` (store, backups — ignored when an old backup has it), the yen
  and dollar rows in mock data, the currency names in the dictionaries. Every screen counts `DEFAULT_CURRENCY`.
- Owner: **add/edit screen redesigned** (§4): Expense | Income first, amount centred, the pad closed until the
  amount is tapped (owner chose this over opening it at once; one extra tap, more control). It opens by
  animating its holder's height 0 → pad height (pad always mounted, revealed bottom-up, hidden from touch and
  screen readers while closed), so the bar rises while Save stays put — a first try with layout animations
  made Save drop in from above the pad (owner, on the phone). ⌄ and Back hide it; day chip + note on one line.
  `ChoiceSheet`'s hint is optional now.
- Save: a first version disabled the button and changed its words ("Enter the amount" → "Pick a category");
  owner rejected it (people press it and nothing happens). Now always enabled, "Save"; a press with something
  missing nudges (`hapticNudge`, shake, scroll, a line via `FormField`'s new `message`).
- Quick-amount chips: number only ("10.000", "100.000" — `formatQuickAmount`), one font size for all, no
  per-chip shrinking (owner: "Rp 100.000" looked untidy next to "Rp 10.000"). Screen readers still hear the
  full amount.

**2026-11-22 — release 0.3.0 (MINOR)**
- Owner (#1): Home's card shows **Spent | Income at the same size**; "left" is a small line, **hidden until the
  period has income** (owner: no minus without income); over the income it's calm text. The bell's period
  recap follows the same rule ("Spent X" only, when there was no income).
- Owner (#8): **search moved onto Home** (field under the card; card fades to a one-line count; date chips This
  month · Last month · 3 months · All time · Pick dates…; category chips; Cancel/Back ends it). The `search`
  route and the header magnifier are gone. `searchTransactions` takes an optional `range`; the chips' ranges
  come from `searchRange` (pure, tested); state lives in `useTransactionSearch`; UI in `SearchPanel`.
- Owner (#9, "take all"): bell kinds **`tanggal_tua`** and **`year_recap`**, and a richer `recap` (`biggest`,
  `compare`; optional, so 0.2.x rows still read). Choices made while building: tanggal tua = last 7 days,
  needs income and something left; "usual" = average of the 3 periods before, only when all 3 have data,
  thresholds 1.25× / 0.75×; the year recap is written in the first two periods of the new year only, for the
  previous year's periods. Indonesian avoids judging words ("terbesar/terkecil", not "boros/hemat").
  Recurring-transaction messages wait for recurring transactions (phase 7).

**2026-11-23 — release 0.4.0 (MINOR)**
- Owner (#7): three new themes — **Matcha** (calm green), **Iced Latte / Kopi Susu** (warm cream and coffee),
  **Pitch Black / Hitam Pekat** (true black, soft grey text, calm gold; replaces the navy "Midnight" draft,
  too close to Dark). Values in §6.1. Kopi Susu's `success` and `danger` were darkened from the draft to pass
  on its `track`. Existing tints reused (light themes: light tints; Pitch Black: dark tints) — all pass.
- Owner on the phone: the first Matcha (`#F3F7F2` canvas) was hard to tell from Light, and its money colour and
  income were both green. Redone: matcha-latte canvas `#E9F0DF`, matcha-powder `#9DBE5E` fills, spending in deep
  "matcha ink" `#3F5320`, income teal-green `#1C6B58`.
- Owner: **Light's money colour is now its blue** `#2F62D6` (was TracKar's green `#167A4F`, identical to its
  `success`, so Spent and Income — side by side since 0.3.0 — looked the same; its swatch showed blue while
  the screen was mostly green). Income stays green. Every theme now has a money colour distinct from income.
- §6.1's "never pure black" rule now reads "Dark is navy; Pitch Black is the one true-black theme" (owner).
- New theme keys are additions: old backups still restore; a backup with a new theme restored on an older
  app falls back to the default theme (`sanitizePrefs`).

**2026-11-23 — release 0.4.1 (PATCH): fixes from the 0.4.0 audit (docs/AUDIT-0.4.0.md, release 1 of its plan)**
- S2: `validateBackup` refuses transactions with a non-whole/non-positive `amount` or a non-ISO `occurred_at`
  (proved accepted before, by a script). The database CHECK stays as the second line.
- S3: the picked restore file is deleted once read; older export files at the next export.
- B2: the year recap's "once" is the device marker `lastYearRecap` (`yearToRecap`, pure and tested).
- B5: a start-day change (Settings or restore) moves `lastRecapPeriod` to the period just before now under the
  new rule (`recapHandledThrough`); recap dedupe keys carry the start day (`recapDedupeKey`). Found while fixing
  it: "tanggal tua" had the same key collision — its key carries the start day too.
- B6: past the income the bell's recap says "Z more than your income", like Home.
- K2: `errorAlert`'s fallback and `home.loadError` no longer show technical messages.
- K3: `.prettierrc` added (§12); `endOfLine: auto` because of CRLF working copies.

**2026-11-23 — release 0.4.2 (PATCH): the add / edit screen and navigation (docs/AUDIT-0.4.0.md, release 2 of its plan)**
- B10 (owner, on the phone): a double tap on "+ New" opened two category editors. Every root-stack screen is
  now `dangerouslySingular` (§12). Read from expo-router 58.0.32's source: `router.push` goes through a reducer,
  so a second tap sees the screen the first one opened, and the stack router moves that route to the top
  instead of pushing a new one. Not a debounce: a time window can be shorter than a slow phone's lag.
- B1: opening the pad closes the keyboard (`KeyboardController.dismiss`), wherever it opens from.
- B3: the "missing" line is cleared once its part is filled (state adjusted while rendering).
- B4: `update` in the form is functional, so two quick key taps both count.
- B7: after Delete the form keeps the last copy of the transaction while the modal closes.
- B8: the form's category grid filters by the chosen kind; `useDbQuery` unchanged (emptying its data would
  make Home flash blank on every period change).
- B9 (list and search panel overlapping for ~0.2 s): left unchanged until it's seen on the phone.

**2026-11-26 — going online (planned as 0.5.0; spec first, code next)**
- Owner: TangTu moves from offline to Supabase; the repo stays public for others, who each run their own
  Supabase project and build the APK; online only for now; the owner uses it on iPhone through a web app /
  PWA after that. Recorded in §14.9–12; §0.4, §1, §2, §3, §4, §5, §8.7, §10, §11, §12, §13, §15 rewritten.
- Claude proposed, owner to review: `user_id` + row level security on every table; restore as one database
  function; backups stay `format: 1` (uuid ids were proposed first, then dropped the same day for integer ids;
  the owner then chose UUIDs, see the 0.5.0 entry); totals computed in TypeScript over fetched rows; the bell's history online with a unique
  dedupe key per account; device markers cleared on sign-out. Owner answered §14.13–16 the same day: no reset in
  the app, no Docker (manual checks), a development project, auto-backup off.
- Checked in Supabase's docs on 2026-11-26: client keys are now **publishable** keys (`sb_publishable_…`; the
  legacy `anon`/`service_role` keys are deprecated in early 2027); the Expo guide persists the session with
  `expo-sqlite/localStorage` and reads `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
  free projects are paused after 1 week of inactivity (500 MB database, 2 active projects); RLS policies use
  `(select auth.uid()) = user_id` `to authenticated`; dashboard schema edits break `supabase db push`.

**2026-11-26 — release 0.5.0 (MINOR under 0.x; MAJOR by purpose): online with Supabase**
- Built as §0.4/§2/§3/§5/§11 now describe. Data access stays in `src/db/*Repository.ts` with the same function
  names and an `Db` (SupabaseClient) first argument, so the screens only swapped `useSQLiteContext` for `useDb`.
- Schema: one migration. A composite foreign key `(category_id, user_id, kind) → categories (id, user_id, kind)`
  enforces "same account, same kind" without a trigger. Search, the grid's order, the used-categories chips and the
  restore are SQL functions (security invoker: RLS applies), so no query is built from strings in the app.
  `replace_all_data` maps old ids to new ones in a jsonb map (no temp table: the role may lack TEMP).
- Pages: Supabase returns at most 1000 rows per request; `fetchAll` pages every list that can grow (a year of
  transactions is more).
- Errors: a call that never reached the database (no connection, paused project, 5xx) is `connection`; a dead
  session is `auth.signedOut` (the session listener then shows sign-in); anything else stays unexpected.
- Offline data: `legacyRepository` checks the file exists before opening (opening would create an empty one),
  reads `Categories` and `Transactions`, and the move is the normal restore with `announce: false`.
- Tests: the old SQLite harness is gone; 15 schema tests on PGlite (mutation-checked: switching RLS off one table
  fails them), logic tests over in-memory rows (`__tests__/support/memory.ts`), the live check for the glue.
- Ids: the owner chose UUIDs over whole numbers ("lebih aman dan bagus"), before anything shipped, so the one
  migration still holds the whole schema. Honest note recorded with it: with RLS, whole-number ids leaked no data;
  what UUIDs remove is the project-wide counter (how many rows other accounts make), guessable ids, and a
  later need for client-made ids. Cost: `Id = string` through the app, routes check `isId` (anything else is
  "not found", never a Postgres error), orders tie-break on `created_at`, backups `schemaVersion` 4.
- Git ignores `supabase/*` except `supabase/migrations/` (owner: everything Supabase out of git; the migrations
  stay because they hold no data or keys and every self-hosted project is built from them).
- Not verified here: nothing ran against a real Supabase project (none was set up yet) or on a phone; the live
  check skipped. The owner's first run of `npm run test:live` and a sign-in on the device are the first proof.

**2026-11-26 — the owner's project got `init` by hand**
- The GitHub integration did not trigger after pushing `release/0.5.0` (no check on the commit, no tables after
  10 minutes), so the owner ran `20261126000000_init.sql` in the SQL Editor and inserted its row
  (`20261126000000`, `init`) into `supabase_migrations.schema_migrations`; checked on screen. Checked from the
  development machine afterwards: the three tables exist and a guest (publishable key, nobody signed in) is
  refused on all three, on an insert and on `replace_all_data` (401, permission denied).
- `npm run test:live` on the owner's two test accounts passed, 5 of 5 (the same day): categories (create, names,
  reorder, archive, delete + Undo), transactions (embedded category, Undo by upsert, a used category kept),
  the bell's dedupe per account, row level security between the two accounts through the API, and backup
  restore into the other account with new ids plus a year of mock data (more than 1000 rows, so paging works).
  The two accounts were allowed by name (`TANGTU_LIVE_ALLOW_EMAILS`, the guard otherwise wants "test" in the
  email). Not seen yet: the policy counts (3, 4, 4); and nothing was tried on a phone.
- Left behind: the two test accounts hold the mock data (a year of it); signing in to them shows it. The owner's own
  account is untouched.

**2026-11-26 — release 0.6.0 (MINOR): the web app, layout E**
- Built as §0.4 step 6, §2 (Web), §4 (wide windows, layout E), §5 and §11 now describe. The phone app's behaviour
  is unchanged; its code changed only where it had to be shared: `Alert.alert` → `showAlert` (still the system
  dialog), the preference store and the backup files behind `src/platform/`, search with a `panel` mode, row
  actions exposed by `useTransactionActions`, the toast at most 560 wide.
- Choices made while building, for the owner to confirm or change: the wide layout starts at **960 px**; the
  quick entry **keeps kind, category and day** after Save; the tab rail on the left; the other screens in a
  760 px column; the iPhone status bar style `default` (dark text on a light bar, also in dark themes). The web
  icon is the app's current icon (still Expo's template: the app icon is the owner's decision, §13.7).
- Platform twins (`.web.ts(x)`) keep one import path for both builds; `__tests__/platform-files.test.ts` checks
  that each twin exports the same names as its phone file and imports none of the phone-only modules.
- `Alert` does nothing in React Native for Web: without `showAlert` the web app's deletes would neither ask nor
  happen. ESLint now refuses `Alert` from `react-native` outside `useDialogStore`.
- Web restore: expo-document-picker never reports a cancel in a browser (its docs), which would leave Restore
  busy forever; the web twin uses its own file input with the `cancel` event and a focus fallback.
- `unstable_settings.anchor = '(tabs)'` (`initialRouteName` until 0.6.2; SDK 58 calls that deprecated): a screen opened straight from an address (a reload on
  `/settings`) still has Home under it and a Back button. Signed out, an address still lands on sign-in.
- Checked in Chrome on the web export, signed in to test account A (`admin@`): sign-in; Home at 390 px (phone
  layout) and at 1280/1440 px (layout E, light and dark, English and Indonesian); quick entry by keyboard (Tab,
  Enter saves, the cursor returns to the amount), Undo of the add; Delete through the web dialog and its Undo
  (the row was back in 0.4 s); Settings, the form, Categories, Notifications, Charts at both widths; a reload
  on `/settings` (Back present) and signed out (lands on sign-in); backup export (downloaded, `format` 1,
  `schemaVersion` 4), restore of that file (dialog, 10 categories, 521 transactions), Undo restore, a cancelled
  file chooser. Not checked: Safari, the iPhone and its Home Screen app, the share sheet path (Chrome on the
  desktop downloads), the service worker on a real HTTPS deploy, Vercel itself (needs the owner's account),
  and the phone app on a device (the shared changes are type-checked and the Android export builds).

**2026-11-27 — release 0.6.1 (PATCH): addresses other than `/` on Vercel**
- On the first deploy (`tangtu.vercel.app`, 0.6.0) the app, the manifest and `sw.js` loaded, but any other
  address (`/settings`, a reload on a screen) was Vercel's 404: the rewrite pointed at `/index.html`, which
  `cleanUrls` redirects to `/`, so nothing matched. The rewrite now points at `/` (as Expo's Vercel guide does).
  Checked on the live site before the fix: `/` 200 with the security headers, `/manifest.webmanifest` and `/sw.js`
  200, `/settings` 404, `/index.html` 308 → `/`. The fix itself is only checkable on Vercel after the push.
- Release check, one exception (owner, 2026-11-27): `expo-doctor` failed 1 of 20 because Expo published
  `expo` 58.1.0 and five patch updates overnight (it passed 20/20 for 0.6.0 the day before). 0.6.1 changes only
  the deploy config, so it ships without the bump; `npx expo install --fix` goes into the next release, where it
  is tested on the phone. Typecheck, 172 tests, lint, the npm 10 lockfile check and the web export passed.

**2026-11-27 — release 0.6.2 (PATCH): layout E reworked after the owner's first look**
- Owner's feedback on the live web app: the spent and income figures were too small to catch the eye, the
  quick-entry card felt small and not modern, the period sheet stretched across the screen looked bad, the category
  list's arrow was ugly, and a new account showed no categories (by design, §7.3; the hint now says how to add one
  straight away). Built as §4 now describes: the summary card, the roomier quick-entry card, sheets as centred
  dialogs on wide windows, TangTu's chevron and the category badge in the list, a **New** button.
- The web dev server threw "Cannot manually set color scheme" (NativeWind sets the scheme once its CSS arrives,
  which `darkMode: 'media'` forbids); `tailwind.config.js` now says `darkMode: 'class'` (no `dark:` classes exist).
  Not reproduced before the change; gone after it on `npx expo start --web`. The export never had it.
- `unstable_settings.initialRouteName` → `anchor` (SDK 58 warned it was deprecated); a reload on `/settings` still
  has Back, and signed out still lands on sign-in (checked on the dev server).
- Checked in Chrome on the export at 1024, 1280, 1440 and 1866 px, light and dark: the card, the entry row wrapping
  in two whole groups, the month dialog. Not checked: Safari, the iPhone, the phone app on a device.
- Release check exception again (owner said "commit push merge"): `expo-doctor` still flags Expo 58.1 and five patch
  updates; the bump waits for a release that is tested on the phone. Everything else passed.

**2026-11-27 — release 0.6.3 (PATCH): the tab bar under Safari's toolbar**
- Owner, on the iPhone in Safari (not yet from the Home Screen): the Home | Charts tabs were cut off at the bottom.
  The page was `height: 100%`, which in iPhone Safari is the height with its toolbars hidden, so the bottom of the
  app sat under the toolbar. `public/index.html` now sizes `html`, `body` and `#root` with `100dvh` (the visible
  height, following the toolbars) where the browser has it, `100%` otherwise. From the Home Screen there is no
  toolbar; the tab bar then keeps clear of the home indicator through the safe-area inset (`viewport-fit=cover`).
- Checked: the export's page carries the rule. Not checked: an iPhone (no Safari here; Chrome's phone emulation has
  no toolbar to hide behind) — the owner's look on the phone is the proof.

**2026-11-27 — release 0.6.4 (PATCH): the tab labels, for real this time**
- 0.6.3 did not fix it: the owner (iPhone, iOS 18.6.2, Safari, app 0.6.3) still saw "Home" / "Charts" cut off.
  Measured in Chrome at 375×685 it reproduced: the tab bar fitted the screen exactly (bottom at 685), but the label's
  box was 10 px high for 11 px Nunito, and the web clips a text box (`overflow: hidden`). React Navigation's bar is
  49 high and each tab has a fixed 5 px padding top and bottom around a 28 px icon, leaving the label 10 px; the phone
  draws text past its box, so only the web showed it. The web's bottom bar is now 56 + the safe area (the label gets
  15 px, measured); the phone app keeps 49 and the wide rail is unchanged. 0.6.3's `100dvh` stays: it is the right
  height in Safari, it just wasn't the cause.
- Lesson kept: measure before fixing. The first fix was reasoned from the screenshot alone.

**2026-11-29 — release 0.6.5 (PATCH): the app icon**
- The owner asked for five clean logo directions with different design approaches (a Claude design canvas): A
  lettermark (two joined t's), B calendar (the last day lit), C crescent coin, D coin mascot, E wallet T; first in
  Cherry Blossom, then recoloured to Pitch Black on request. Chosen: **B in Pitch Black**. Built as §6.4 now says;
  it replaces the template icon everywhere (Expo `icon`, Android adaptive icon, web icons, favicon, splash image).
- Rendered from SVG with Chrome (transparent background) into the template's file names, so `app.json` only
  changed the adaptive icon's `backgroundColor` (`#FCF6F9` → `#1F1F1F`). Checked by eye: the full icon, the
  adaptive icon under a circle mask, the monochrome on a dark ground (one overlapping day removed), the favicon
  at 48 px (rings added so it reads as a calendar, not a wallet).
- Not checked: the icon on a real Android launcher (needs an APK build) and on the iPhone Home Screen (the PWA
  picks up the new `apple-touch-icon.png` only when it is added again; iOS caches the old one).
- The tagline follows the language (owner, same release): "Welcome to Tanggal Tua" in English, "Selamat Datang di
  Tanggal Tua" in Indonesian — capitalised as the owner wrote it, so the Indonesian line changed from "Selamat
  datang di tanggal tua". "Tanggal Tua" stays untranslated. The lines stay in `src/constants/brand.ts` (not the
  dictionaries) so they can't be reworded as UI copy; AGENTS.md's brand-line rule says so now. A test pins both.

**2026-11-29 — release 0.6.6 (PATCH): bug sweep, Expo 58.1**
- Expo `58.0.26` → `58.1.0` with `expo-dev-client`, `expo-file-system`, `expo-router`, `expo-sharing` and
  `expo-splash-screen` patches (`npx expo install --fix`, lockfile re-synced with npm 10); `expo-doctor` 20/20
  again. Their changelogs were read first: the one breaking change (expo-router: an external URL as
  `Stack.Protected`'s `redirectTo` now throws) doesn't touch TangTu, which has no `redirectTo`; expo-file-system's
  `copy`/`move` change and expo/fetch's body handling aren't used.
- Two independent code reviews (data layer; screens and hooks) besides the known list. Fixed:
  - **Account data on the device is forgotten whenever the session ends**, not only on Sign out (a session revoked
    in the dashboard or expired left the "Undo restore" copy and the device markers for the next account).
    Pending toasts and dialogs go too.
  - **An Undo that fails says so** (§5): ToastHost swallowed it; the "undo an add" paths also swallowed every
    error. Now only "already gone" is ignored (`unlessGone`); the rest shows a dialog and every screen re-reads.
  - **Sign-in says why it was refused**: not confirmed (`email_not_confirmed`), too many tries (429), or no match.
  - **A new query that fails shows the error, not the previous query's data** (`useDbQuery`): offline, switching
    the month used to leave the old month's figures under the new name for good. Measured in Chrome offline: the
    error shows once supabase-js stops retrying (about 7 s); until then, and for one round trip online, the
    previous figures stay (kept on purpose: blanking would flash Rp 0 on every month switch and keystroke).
  - Search failures show "Can't reach your data" (they failed silently, results unchanged).
  - The editor opened offline or for a transaction that's gone, and a category whose first read failed, say so
    instead of a blank screen; the bell's list shows the error instead of "Nothing here yet", and is only marked
    seen once read; deleting a category offline says so.
  - A restore whose answer was lost (connection) keeps its safety copy; only rows the database refused (codes 22…,
    23…) read "backup damaged" — a timeout or a missing function no longer blames the file.
  - Bell markers (recap, What's new, year recap) are written after the message, so an offline launch tries again.
  - The number pad's "000" near the digit limit changes nothing (it multiplied by 100 or 10).
  - Wide quick entry: the day is today unless picked (it stayed on the day the page opened); spoken labels say
    "+" for income and include Left.
  - `clearActivity` filtered a UUID column numerically (unused, would always fail).
- Noted, not changed: reordering categories is one update per category (a connection lost mid-way leaves a mixed
  order); an edit doesn't check the row still exists; `fetchAll` assumes Supabase's default 1000-row page (the
  README now says not to lower "Max rows"); the 409 the browser logs for the bell's dedupe insert (harmless; a
  change would need the live check, which empties the two test accounts).
- Checked: typecheck, 177 tests, lint, expo-doctor 20/20, the npm 10 lockfile, web and Android exports; in Chrome
  on the export: quick entry, Undo of an add, Delete and its Undo (0.2 s), offline month switch (error after
  ~7 s, old rows gone). Not checked: a device, the session-revoked path (needs revoking a session in the
  dashboard), the sign-in messages against Supabase (the mapping is unit-tested on Supabase's codes).

**2026-11-29 — release 0.6.7 (PATCH): Dark is the default theme**
- Owner: the app starts in Dark instead of Cherry Blossom. `DEFAULT_PREFS.defaultTheme` and the fallback for an
  unknown theme are `dark`; the native splash background, the loading screen behind it, the web page's colour
  until the app draws, the manifest's `background_color` / `theme_color` and `theme-color` are `#1A1B26` (no pink
  flash before a dark app); the iPhone Home Screen status bar is `black` (it was `default`, a white bar).
- Saved choices are left alone (no migration): an install that saved Cherry Blossom keeps it, since the old
  default and a deliberate pick can't be told apart. The owner switches once in Settings → Theme.
- Not checked on a device: the native splash colour needs an APK build; the PWA status bar needs adding it to the
  Home Screen again.

**2026-11-29 — release 0.7.0 (MINOR): wallets**
- Owner, the same day (§14, 17–22), after an interactive mock-up for the phone and the web: several wallets per
  account, moving money between them, a starting balance per wallet. MINOR: a new capability that changes what the
  numbers mean (Home shows one wallet's figures, a balance appears).
- Migration `20261129000000_wallets.sql` (append-only): `wallets` and `moves` with row level security, composite
  foreign keys so a transaction or a move can only point at the same account's wallets, `transactions.wallet_id`
  backfilled to a main wallet made for every account with data, a trigger so an app older than 0.7.0 still saves
  (to the main wallet), `ensure_main_wallet()`, `wallet_balances()`, `search_wallet_transactions(…, p_wallet)` and
  `replace_all_data` with wallets and moves (the two-argument version calls it, so 0.6.x restores keep working).
  Checked on PGlite (`__tests__/wallets.schema.test.ts`): backfill, the old-app insert, RLS between two accounts,
  the rules, balances, search, restoring wallets and moves, old backups, a bad move refusing the whole restore.
- Backup `schemaVersion` 5 (§11); `countMoves` is a preference (§5).
- The pure rules (move totals, Count moves, names, order, moves on the list's days) are unit-tested
  (`__tests__/wallets.test.ts`).

**2026-11-29 — release 0.7.1 (PATCH): the wallet switcher in the summary card**
- Owner, from the 0.7.0 phone screen: the wallet above the period was too small, and a bigger one there would have
  squeezed the period. Three options were drawn on the wallets canvas (a wallet bar above, the wallet in the
  summary card, two equal pickers); the owner chose **B**. The switcher is a 44 px pill (32 px badge, name in
  `heading`); Home's header caption is "TangTu" again and "This month" labels Spent | Income; Charts keeps "Charts"
  over the period and shows the pill under it. The wide web layout is unchanged (its wallets are in the left panel).
- Checked in Chrome at 390 px on the web export with test account A: Home, the wallet sheet from the pill, Charts.

**2026-11-29 — release 0.7.2 (PATCH): the README as a public project page**
- Owner: the GitHub repository becomes public, as a portfolio piece. The README now explains the app and its
  features with screenshots (phone and wide web, the six themes, Bahasa Indonesia), each with a short explanation,
  plus how it's built; the self-hosting steps are unchanged.
- The screenshots come from the web export (the phone ones at 390 px, the same React Native screens the Android app
  shows), signed in to test account A after the owner agreed to replace its data with the mock data; every email on
  screen was replaced with `dewi@example.com` before capture. WebP, 600 px wide (phone) and 1600 px (web).
- `src/dev/mockData.ts` makes wallets and moves (dev only, §12): starting balances counted from the current
  period's first day, so every balance stays above zero (a test checks it with `wallet_balances()`'s formula).
- `LICENSE` (owner, same day): **MIT, copyright David Putra Herlambang**, replacing the Expo template's file
  (MIT, copyright Expo), which named only Expo. A "Portions copyright 650 Industries (Expo)" line stays for the
  template the project started from. MIT fits the README's invitation to run your own TangTu; code copied from
  TracKar (same owner) is covered too. `package.json` has `"license": "MIT"` (still `"private": true`, so it is never
  published to npm). Not changed: the app.

**2026-11-30 — release 0.8.0 (MINOR): 15-digit amounts, more colours; long amounts, "Last day of the month"**
- Planned as 0.7.3 (PATCH) for the first two items below; the owner then asked for 15-digit amounts and more category
  colours and chose to ship everything as one release. 15 digits is a new capability (a changed limit in §3/§4), so
  MINOR. The 0.7.3 notes follow, then the 0.8.0 additions.
- Owner: from the 9th digit the amount in the add form read "Rp 200.000.0…". Measured in Chrome on the 0.7.2 export:
  the form's amount used `adjustsFontSizeToFit`, which the web ignores, so `numberOfLines={1}` cut it with an
  ellipsis (12 digits: "Rp 200.000.0…"). Options proposed (steps by digits, a smaller "Rp", spoken words under
  the number); the owner chose steps + a smaller "Rp".
- The form: the symbol at 55% of the size, the number stepping down 44/36/30/26/22 px by the **width the amount
  button has** (`entrySize` in `money.ts`, an estimate of 0.57 em per character, a little long on purpose), one
  fixed height so nothing jumps. A first version stepped by character count alone and still cut the amount at
  320 px (even 8 digits), which the measurement showed; the width-based version fits at 390, 360 and 320 px.
- Home had the same bug: with a 12-digit expense, Spent read "Rp 200.005.89…" and the daily average "Rp 6.666.863…".
  `AmountText` now picks its size from its column on the web (`fitFontSize`, `utils/fitText.ts`, never below 11 px);
  the phone's own `adjustsFontSizeToFit` still works and is left alone.
- Not fixed, said plainly: at 320 px a 12-digit amount in a list row and the daily-average column can still end in
  "…" (rows use `adjustsFontSizeToFit` too; the amounts are far beyond real use). The wallet pill ends in "…" for
  a long wallet name on a narrow phone.
- Pay on the last day: the owner asked to set the period to start on the last day of each month. Start day 31 already
  did exactly that (§3, checked against the owner's examples: 31 Oct → November, 30 Nov → December), so no new
  capability and no new stored value: the start-day sheet now offers "Last day of the month" and Settings says
  "Last day", instead of leaving people to guess that 31 means it. PATCH, since behaviour and data are unchanged.
- Then the owner asked for clearer wording, maybe in the theme's secondary colour. Proposed: colour alone (a long
  paragraph stays long), short lines + one coloured example, real start dates on the button, and the period in
  force on the Settings row; the owner chose the last two with the short lines. The colour is `primaryText` (gold
  in Pitch Black), which is contrast-checked for text in every theme; `accentAlt` is not. "For example your payday"
  moved into the sheet ("Pick your payday"). `formatPeriodStarts` (format.ts) lists the start days.
- Checked: typecheck, 209 tests, lint, expo-doctor, the npm 10 lockfile, web and Android exports; in Chrome on the
  export: the add form at 390/360/320 px with 8–12 digits, Home with a 12-digit expense, the start-day sheet and the
  period it gives today (30 Nov – 30 Dec). Not checked: a phone or the APK (the phone path keeps its native fitting).
- **15 digits** (owner: don't assume how rich anyone is). Three designs were compared on an interactive page (smaller
  and smaller; wrapping to two lines; words + exact number); the owner chose words + exact number, with "billion" and
  "trillion" in English. `maxWhole` 15 for rupiah (the form, the wide quick entry, a wallet's starting balance);
  `compactAmount` / `formatCompactNumber` (money.ts). The wide quick entry shrinks the font to fit and shows the words
  under the row.
- **The exact-total guard** (owner chose it over "leave it" and "BigInt everywhere"): migration
  `20261130000000_money_total.sql` adds `account_money_total()` (exact sum as text, security invoker, tested on PGlite
  past 2^53); `moneyRepository.assertExactTotal` runs before creating or editing a transaction, a move or a wallet's
  starting balance; `validateBackup` refuses a file over the limit and an amount that isn't a safe integer. Undo puts
  rows back unchecked (they fitted before). **The migration must be applied before 0.8.0 is used**; until then the
  check is skipped (PGRST202), nothing breaks.
- **Category colours:** 12 instead of 8: red, lime, indigo, magenta (§7.1, with the two rejected tries and why).
- Checked: typecheck, 217 tests (contrast for all twelve tints in six themes; the money total on PGlite), lint,
  expo-doctor, the npm 10 lockfile, web and Android exports; in Chrome on the export: the add form with 8–15 digits at
  390 and 320 px, the wide quick entry with 15 digits, the colour picker in Light, Cherry Blossom, Dark and Pitch Black. Not checked: the
  guard against the live project (its migration isn't applied yet), a phone or the APK.

**2026-12-01 — release 0.8.1 (PATCH): the bell's detail sheets**
- Owner, from the phone: the sheets were one long paragraph ("Spent Rp 11.686.000 · income Rp 9.732.500 · Rp
  1.953.500 more than your income", the period's dates stuck at the end, and "1 day left… about Rp 1.913.010 a day"
  repeating what's left). Five designs were compared on an interactive page (clean list, number tiles, story,
  receipt, visual); the owner chose number tiles (B), the same shapes as Home's summary card and Charts' bars. §8.7.
- No new data: every figure comes from what the rows already store. The list's preview text is unchanged except the
  last-day "tanggal tua".
- Found on the way: a local web export carried `version: 0.6.5` in expo-constants' web manifest (Metro's cache kept
  an old transform after app.json changed), so the test account got a "What's new in 0.6.5" row. Production was not
  affected (the live bundle reads 0.8.0, checked); exports for checks now use `--clear`.
- Checked: typecheck, 225 tests (`activity-detail.test.ts`), lint, expo-doctor, the npm 10 lockfile, web and Android
  exports; in Chrome on the export, signed in to test account A with one message of each kind added: every sheet in
  Pitch Black and Light. Not checked: a phone or the APK.

**2026-12-02 — release 0.9.0 (MINOR): preferences follow the account**
- Owner: "Month starts on" kept going back to day 1 and the theme to Dark. Cause: the preferences lived only on the
  device (localStorage on the web), and on the iPhone removing the Home Screen icon removes its storage, the session
  with it. Nothing was in the database: its tables are categories, transactions, activity, wallets and moves. MINOR:
  a new capability (preferences that travel with the account).
- Chosen with the owner: the account's user metadata, not a new table, so there is no migration to run; the newer
  change wins (§11). Also told the owner the icon needn't be removed to update: pages load network-first, and on
  the iPhone a fully closed app (swiped away) opens the new version; not confirmed on the owner's phone.
- Also in 0.9.0, owner: scrolling felt stiff on the phone, and after an accidental swipe on a row it stopped working
  for a moment. Confirmed with real touch input in Chrome (phone size): a scroll that started on a transaction row
  moved the list 0 px (from the summary card it moved ~300 px). Cause: react-native-gesture-handler 3.3's
  `ReanimatedSwipeable` passes `touchAction="pan-y"` only to its detector, and the web handler resets its config to
  `touch-action: none` on every config update, so each row blocked the browser's scroll; it also opened on 10 pt of
  sideways drift with no vertical limit. `SwipeActions` is now TangTu's own (Gesture.Pan with `activeOffsetX` ±15,
  `failOffsetY` ±10, `touchAction="pan-y"`; one open row; closes on scroll or tap; §5). Measured after: scrolls that
  start on a row, start a little sideways, or follow a swipe move the list 519–628 px; a flat 120 px swipe opens the
  buttons without scrolling; tapping the open row closes it; Edit on the open row opens the editor. Not checked on a
  phone: the iPhone Home Screen app, and the APK (where `touch-action` doesn't apply, but the stricter start does).
- Checked: typecheck, 231 tests (`prefs-sync.test.ts`), lint, expo-doctor, the npm 10 lockfile, web and Android
  exports (`--clear`); in Chrome on the export with test account A, its preferences cleared first: device 1 picked
  Pitch Black and the last day; a brand-new device 2 signed in and showed both; device 2 picked Light and device 1
  showed it after reopening; no page errors. Not checked: the iPhone Home Screen app itself, or the APK.

**2026-12-02 — release 0.9.1 (PATCH): a changed theme is saved at once**
- Owner, on the real account: after 0.9.0 the start day came back on a reinstalled iPhone app, the theme didn't.
  Reproduced in Chrome on test account B (not the owner's account, not A, which the owner's tests also touched): set
  the start day, wait, pick Pitch Black and close the page 0.5 s later; a fresh device got the start day and Dark.
  Cause: 0.9.0 waited 0.8 s after the last change before saving, and an iPhone stops a closed app's page at once.
- Now a change is saved at once, one save at a time with the latest values sent right after, and a pending one goes
  when the app moves to the background. Same test after: closed 0.5 s and 0.3 s after picking, the fresh device got
  Pitch Black and the last day. A change still needs a moment of network: closing the app the instant you tap can
  lose it, and that device's next open sends it (unless the app was removed).
- Checked: typecheck, 231 tests, lint, expo-doctor, the npm 10 lockfile, web and Android exports (`--clear`); the
  test above in Chrome. Not checked on the owner's iPhone.

**2026-12-05 — release 0.10.0 (MINOR): put wallets and categories in your order; the note next to the pad**
- Owner asked for three things and picked from a canvas of options: wallets reordered by a grip on mobile and web
  (option A), categories reordered in a way that can't happen by accident (option B, a Reorder mode), and a note that
  isn't hidden behind the number pad (option B, with the day as a calendar leaf, B3, so the day chip doesn't squeeze
  the note).
- Wallets: a grip on each wallet but the main one, dragging at once (`SortableList` `activation="immediate"`); each
  drop saved (`reorderWallets`: positions 1… for the non-main wallets, the main one untouched and still sorted first)
  with Undo. Kept (not asked, and the rule before): the main wallet stays first.
- Categories: the list's grip (hold 150 ms) is gone; "Reorder" opens a grid (`SortableGrid`) where a tile is held
  150 ms and dragged; each drop saved as before (`reorderCategories`); Done offers Undo for the round. Kept: the
  form's grid is still most-used first (the custom order shows in Manage categories, as before).
- Reordering without a finger (both): screen readers' adjust actions (Move up / Move down) and, on the web, the arrow
  keys on a focused grip or tile.
- The form: the day and note moved from under the grid into the bottom dock above the pad and Save.
- `SortableList` now follows its parent's order (not only its set of rows), so Undo shows straight away.
- Also: Expo's patch updates (expo 58.1.1, expo-router 58.0.34, expo-file-system 58.0.16), which expo-doctor asked for.
- Checked: typecheck, 236 tests (pure reorder arithmetic added), lint, expo-doctor 20/20, the npm 10 lockfile, web and
  Android exports (`--clear`; no dev tools or secret key in the bundles); in Chrome on test account B (three test wallets
  added to B for this): a wallet dragged with the mouse and with touch, Undo, ↑/↓ on a focused grip, the order kept
  after a reload; the Reorder mode (a 60 ms flick on a tile moves nothing, hold then drag does; Done, Undo); the form
  with the pad open (note at y 459 of 844, in view). Not checked on the owner's iPhone or the APK.

**2026-12-05 — release 0.10.1 (PATCH): one demo clip per feature in the README, and a Categories reorder fix**
- Owner: the README should win over the people who look at the repository (hiring managers, among others), so it
  shows the app moving. A first take was two long tours (one wide, one phone); the owner then asked for **one clip per
  feature, each in a web and a phone version**, since a short clip about one thing is easier to follow than a long one
  about everything. The long tours were dropped. Nothing changes in the app because of the clips.
- Five features, ten files in `docs/screenshots/demos/` (`<feature>-web.gif`, `<feature>-phone.gif`): expense (the hero
  under `## Demo`), income, wallets (switch, All wallets, start a move that is not saved), search (note and date
  filter) and charts (scroll, one category's month). Each is 10-17 seconds and 0.6-1.3 MB, 7.8 MB all together. Web:
  640 px wide, 10 fps, 96 colours; phone: 260 px wide, 10 fps, 64 colours. Both are shown at about those widths, so
  nothing is scaled up. Placement: expense is the hero under `## Demo`; the other four are under `## More demos`,
  before the screenshot tour. The README also got a "What this project shows" section and badges for first-time readers
  (keep the test count in it and in "How it's built" current). Further features (themes, reordering, backup, languages) are not covered yet; add a
  pair per feature, and keep each under about 1 MB.
- Recorded from the web export (`expo export --clear`, so no dev tools) with Playwright's video recording in Chrome:
  one fresh browser context per clip, signed in beforehand to **test account B** (filled with the mock data; A was not
  touched) so no sign-in screen is on video. Web is 1280x720 with a drawn cursor and click ripple; the phone is
  390x844 with touch events. Every email on screen is replaced with `dewi@example.com`. Converted with ffmpeg's
  `palettegen`/`paletteuse`. Every clip ends in the state it started in (saves are undone, the move is never saved),
  so the account can be reused. The scripts were temporary and are not kept: redo the takes when the screens change.
- Lessons kept: (1) the supabase-js `signOut()` the test scripts call ends *every* session of that account, so a saved
  browser session stops working after any of them; sign in again right before recording. (2) Playwright's
  `recordVideo.size` must equal the viewport; a larger size does not scale the page up, it leaves the screen in the
  top-left corner of a grey canvas. The video is captured in CSS pixels, so a device scale factor of 2 adds no
  sharpness. (3) Look at a full-size frame of each finished GIF, not only a contact sheet. (4) The first visit to a
  screen flashes its route name ("transaction/new", "category/[id]") while its chunk loads: open it once before the
  clip starts. (5) The stack and the tabs keep earlier screens mounted, so a text locator can match a hidden one;
  aim at the visible element.
- Fix found while recording: in Categories, tapping Done straight after a drop gave no "Order saved / Undo" toast. The
  screen compared the order before the drop with the one it held in state, and a drop had not updated that copy yet;
  it now keeps the order the last drop produced (`droppedOrder`) and compares against that.

**2026-12-12 — release 0.10.2 (PATCH): the note under the keyboard on the iPhone**
- Owner (iPhone, iOS 27, the web app): after typing an amount, tapping the note let the new keyboard toolbar (the
  arrows and the tick) and the keyboard cover the note row, so the note could not be seen while typing it.
- Cause: on the web react-native-keyboard-controller is a no-op (its bindings are empty functions), so the form's
  `KeyboardStickyView` never moved the bottom bar (day, note, Save). The page kept its full 100dvh and only Safari's
  own pan towards the focused field brought the note up; with iOS 27's taller toolbar that pan comes up short.
- Fix, web only: `src/platform/keyboardViewport.web.ts` (installed from the root layout) fits the page to
  `visualViewport.height` while a keyboard is open (`keyboardFitHeight` in `src/utils/keyboardFit.ts`: more than
  120 px covered, not pinch-zoomed) and scrolls Safari's pan back to the top, so the bottom bar sits right on the
  keyboard's toolbar whatever its height; the bar drops its safe-area padding meanwhile. The phone twin is empty;
  the Android app is unchanged. Side effect, the same as the Android app: on Home the tab bar now stays above the
  keyboard while searching.
- Checked: 6 new tests for `keyboardFitHeight`; in Chrome at 390x844 with a stand-in `visualViewport` (Chrome has no
  iPhone keyboard), with 420 and 360 px left visible the note row and Save sit inside the visible part (Save's bottom at
  408 and 348) and the page returns to 844 when the keyboard closes. Not checked: a real iPhone (no iOS here). The
  owner's look on iOS 27, in Safari and from the Home Screen, is the proof.
- Also in this release: Expo published SDK 58 patches during the week and `expo-doctor` failed on 8 packages, so
  `npx expo install --fix` (expo 58.1.3, expo-router 58.1.0, react-native 0.88.2, react-native-screens 4.31.0 and four
  smaller ones) and the lockfile re-synced with npm 10. After it: all checks green, the web build's navigation
  smoke-tested on test account B (Home, Charts, the add form, Settings; phone size and 1280 wide; no page errors).

**2026-12-13 — 0.11.0 (MINOR): shared subscriptions ("Patungan") and service logos**
- Owner's proposal: track what family members owe for shared subscriptions the owner pays on a credit card (Spotify
  and YouTube Premium Family), and record their payments into a chosen wallet and category. Decided with the owner:
  dues grow monthly on a billing day; amounts set per member (a suggestion of price ÷ slots, rounded down); Paid
  settles everything owed by default, or fewer whole months, oldest first, as one income transaction; the
  subscription's own charge is not recorded by the feature. Written as a draft in §4; the screens come from a design
  canvas first. A new capability with new tables: MINOR.
- Logos: the owner asked for the real service logos. Raised before fetching: "Ionicons only" (AGENTS.md, §12) and
  third-party trademarks in a public MIT repository (dropping MIT would not change that: the licence covers only
  TangTu's own work). The owner chose real logos with mitigations (§7.5). Taken from Simple Icons 16.40.0: Spotify,
  YouTube, Netflix, Claude, Google Gemini; ChatGPT/OpenAI is not offered there, so it stays a monogram. `NOTICE.md`
  at the root and in `src/brands/`; the rule changed in AGENTS.md and §2/§12.
- Design: three playable prototypes of where it lives; the owner chose **its own tab** (option C). Then three flows
  for picking the service, on the design canvas; the owner chose **typing the name** (option 1): the badge follows the
  name, matching services finish it, "Use the first letter instead" keeps a monogram (§4).
- Built: migration `20261213000000_shares.sql` (three tables with RLS and composite keys; a payment is an income
  linked to its member, `on delete restrict`; `put_share()` saves a share and its members in one call and is also
  the Undo; a 7-argument `replace_all_data`, the 4-argument one calling it); `src/utils/shares.ts` (pure: bill dates
  with 29–31 clamped, dues up to today / the end month / the end date, payments oldest first, the amount history, the
  leaving month, the note, logo matching, the bell's note); `sharesRepository`; the tab, `share/[id]` with the Paid
  sheet (wallet and category chosen in place, no second sheet), `share/edit`; bell kind `share_due` (tapping opens
  the subscription); backups `schemaVersion` 6 (§11). English calls the tab "Shared", Indonesian "Patungan".
- Decided while building (inside what the owner set): a new member starts at the next bill (arrows reach back 24
  months for older dues, so no debt is invented by default); a member with payments leaves after their last month
  instead of being deleted, and a subscription with payments is ended instead of deleted, so every payment keeps
  pointing at someone; the chosen wallet and category become the subscription's default; amounts on this tab are not
  hidden by the eye, like the other lists (§8.6). Ask the owner if any of these should change.
- Verified: typecheck, 277 tests (25 for the dues logic; the schema on PGlite with RLS between two accounts,
  restrict, cascade, restore with new ids; backup v6; the bell's text in both languages), lint, `expo-doctor`,
  `npm ci --dry-run` with npm 10, `expo export --platform android` (no dev tools, no secret key). Not verified yet:
  the migration on the owner's project and `npm run test:live` (it has a new shares test; both wait for the push,
  after a backup), and the screens on a device or in a browser (no browser automation without the owner asking).

**2026-12-13 — release 0.11.1 (PATCH): "Billing starts" for members, and the keyboard on every field of the web app**
- Owner, after trying 0.11.0 (the migration had to be run by hand again, the GitHub integration did not trigger):
  (1) a member who already owes, e.g. two months, because the owner only just started using TangTu: the month
  billing starts must be settable; (2) the 0.10.2 keyboard fix covered the add form's note only, other fields were
  still hidden by the keyboard. Version: both asked "in the same release", so one release. 0.11.0 is already tagged,
  pushed and applied to the owner's database, so it is not rewritten; no schema change, no new data format, a polish
  of the feature and a fix: PATCH (0.11.1), recommended to the owner.
- Billing starts: a labelled row with a month list (§4) on every member without payments, new or saved; before, only a
  new member had two small arrows without a label, and a saved one could not move it.
- Keyboard: see §13.9. Cause found by reading, not by reproducing: 0.10.2 undid Safari's pan, which is what used to
  bring a field in a scrolling screen above the keyboard; the note field escaped because its bar sits outside the scroll
  area. Fixed layers (the sheets) were never part of the fit.
- Logos: 36 more added at the owner's request ("add them all", §7.5), after listing what Simple Icons offers and
  warning that each is a third-party trademark in a public repository. Longest-phrase matching and "first words only"
  for plain-word names, so adding 36 brands doesn't turn "Claude Max" or "Medium plan" into the wrong logo; black logos
  get a white tile on dark themes (`logoTile`).
- Verified: typecheck, 287 tests (new: `fieldScrollDelta`, `keyboardInset`, a member two months behind, brand matching,
  logo tiles on all themes), lint,
  `expo-doctor`, `npm ci --dry-run` (npm 10), `expo export`. **Not verified: any of it on an iPhone or in a browser**
  (no device here; no browser automation unless the owner asks). The owner's look on the iPhone, Safari and from the
  Home Screen, on the wallet and category editors, the sign-in screen, the shared-subscription editor (name, price,
  member name and amount) and the icon search sheet, is the proof.


**2026-12-13 — release 0.11.2 (PATCH): a README demo for Shared subscriptions, and a title-bar flash**
- Owner: the new feature should have a demo in the README, following the standard of 0.10.1, recorded with Playwright
  (asked for explicitly this time). Docs, sample data and a small fix, no new capability and no migration: PATCH
  (0.11.2), the same as 0.10.1 was for the first set of clips.
- Two files, `shares-web.gif` and `shares-phone.gif` in `docs/screenshots/demos/`, under `## More demos` after
  Wallets: the tab, a subscription with its members, a member paying all three months owed (Undo), a new subscription
  (typing "Duolingo Super" finds the logo; the first letters show the matching chips) and a member whose "Billing
  starts" is set to three months back (not saved). Web 640 px, phone 260 px, 10 fps, 64 colours; about 18 s (a little
  over the 10-17 s of the others: five steps instead of three) and 1.0 / 1.3 MB.
- `src/dev/mockData.ts` builds the sample subscriptions (§12), so the clip uses what the README says it uses: Netflix
  Premium, Spotify Premium Family and YouTube Premium Family, ten members (paid up, behind by one or three months, a
  price change, a late joiner, one not billed yet).
- Fix found while recording (the lesson from 0.10.1 again): on the first visit to a screen its route name
  ("share/[id]", "share/edit") showed in the header while the chunk loaded. `share/[id]`, `share/edit`,
  `category/[id]` and `day/[date]`, whose titles are set by the screens themselves, now declare an empty title in
  the root layout. The clips additionally open each screen once before recording, so no blank page is on video.
- Recorded from the web export (`expo export --clear`) on **test account B**, whose data the mock data replaced (the
  seed script's guard needs `TEST_B=1` for B, which is on the owner's list of test accounts); A was not touched. The
  clip ends in the state it started in (the payment is undone, nothing new is saved).
- Verified: typecheck, 288 tests (new: the mock shares validate and every payment points at a member), lint,
  `expo-doctor` 20/20, `npm ci --dry-run` (npm 10), `expo export` for Android (no dev tools, no mock data and no secret
  key in the bundle), and the clips watched in contact sheets and full-size frames. Not verified: the title-bar fix
  on a phone or on the Android app (it was seen only in the web export), and `npm run test:live`.

**2026-12-13 — release 0.12.0 (MINOR): send a shared subscription's bill as a picture**
- Owner: share the bill "to WhatsApp", for the whole group or per person, as a good-looking picture, not just text.
  Proposed: a card drawn by the app, captured as a PNG and handed to the share sheet (a `wa.me` link carries text
  only). Owner's answers: no bank account on the card; the group card shows **every member** in calm words; a
  "TangTu" footer; mockups first, three per card. Six mockups on a design canvas (struk, app theme, service colour);
  the owner chose **C** (the service's colour) for both. Two entry points, kept separate at the owner's request: the
  whole group, and one member. Not a social feature or account sharing (§1): the owner exports a picture by hand,
  like a backup file. A new capability: MINOR (0.12.0). No schema change.
- Built: `share/card` with a live preview; the picture is made once the card is on screen so the tap opens the share
  sheet straight away (Safari's rule). `react-native-view-shot` 6.1.1 on the phone; `html2canvas-pro` on the web
  (the library's documented web path; it notes limits with SVG, and the logo is an SVG path). The Android app needs a
  new build for the native module.
- The group button was first a header icon next to Edit; on iOS 27 (Expo Go) the two sat in a grey glass capsule
  and the owner asked for our own button, so it became a soft button under the totals. The Edit icon alone still
  got a glass circle, so it moved too: first a round icon button beside the name, which the owner found too small and not clear
  enough, then (owner's pick of three) a labelled **Edit** pill there, the height of the members' Paid buttons. The other
  header icons (Categories, a category's screen) are unchanged.
- Verified: typecheck, 303 tests (new: `shareCard.test.ts`: both cards' content, months on the card, members who
  left, the band's contrast for all 41 logos and for letter badges, the file name), lint, expo-doctor 20/20, npm 10
  `ci --dry-run`, `expo export` for Android (no dev tools, no secret key, `RNViewShot` in the bundle) and the web; the
  owner saw the new Edit and Send buttons on iOS 27 in Expo Go. **Not verified:** the
  capture and the share sheet on a phone, in Safari on the iPhone (Web Share with an image file) or in any browser;
  that the SVG logo comes out in the web picture.

**2026-12-13 — release 0.13.0 (MINOR): backups in the Database**
- Owner: backups must go to the Database, with a JSON file elsewhere still possible; the backup screen lists every
  backup and one is picked; always warn before a backup or a restore. Three mockups on a design canvas (A: a backup
  centre, B: pick from the list then a review page, C: a timeline with notes and hold-to-restore); the owner chose
  **B**, and answered: keep **60 days**, automatic **every 2 weeks**, deleting **allowed, asking first**. Also: the UI
  says "Database", not "Supabase". A new capability and a new table: MINOR (0.13.0), with a migration
  (`20261213120000_backups.sql`).
- Read as: the automatic backup doesn't ask (a question every 2 weeks would nag, §1) but says so in a toast; a
  backup of kind `before_restore` is saved before every restore (the review page promised it in the mockup), next to
  the device safety copy, which stays as it was. The 60 days are counted when a new backup is saved, so the newest
  is never removed.
- Not done: the Categories screens' header icons (glass on iOS 26+) are unchanged; other app texts that say
  "Supabase" (sign-in, Settings' account footer, the README guide) are unchanged.
- Verified: typecheck, 320 tests (new: `backupHistory.test.ts`, the rules; `backups.schema.test.ts`, the migration on
  PGlite: row level security between two accounts, 60 days kept, Undo of a delete, a restore leaving backups
  alone), lint, expo-doctor 20/20, npm 10 `ci --dry-run`, `expo export` for Android (no dev tools, no secret key) and
  the web. **Not verified:** any of it against a real database (the migration reaches the owner's project when
  `master` is pushed), `npm run test:live`, and the screens on a phone or in a browser.

**2026-12-15 — release 0.14.0 (MINOR): bills on a calendar ("Tagihan")**
- Owner, from a screenshot of a bill calendar: a bill can become a transaction; weekly, every 2 weeks, monthly and
  yearly; the calendar follows the user's period; unpaid bills lower "left"; a shared subscription can opt in as a
  recurring bill. Three designs on a canvas; the owner chose **A** (a full calendar with the services' logos, "+N" at
  the logo's top right), then the day number **top left**, and monthly bills on the 29th–31st on the **last day** of
  shorter months. A new capability and a changed meaning of "left": MINOR (0.14.0), with a migration
  (`20261215000000_bills.sql`). The UI audit (impeccable, taste-skill; owner notes in `docs/AUDIT-UI-0.13.0.md`, not
  in the repo) is left for 0.14.1, as the owner asked.
- Read as (flagged to the owner): bills are rupiah only, like shares; "left" counts every unpaid due day of the
  period, late ones too, but nothing for a period that is over (its "left" stays what happened); a bill with payments
  is ended, not deleted; Pay is a sheet like Patungan's Paid (the amount can be changed), not the full transaction
  form; a shared subscription's bill is changed from the share, and turning "Show in Bills" off leaves its payments as
  ordinary expenses.
- Verified: typecheck, 344 tests (new: `bills.test.ts`, the due-day rules — the 31st, 29 February, weekly across a
  daylight-saving change, ended bills, a period's dues, "left" per wallet — and `bills.schema.test.ts`, the migration on
  PGlite: the rules, row level security between two accounts, payments and their links, `put_share` with a bill and
  its Undo, restores with the 8-, 7- and 4-argument calls), lint, expo-doctor 20/20, npm 10 `ci --dry-run`,
  `expo export` for Android and the web (no dev tools, no secret key). **Not verified:** the migration on a real
  database, `npm run test:live`, and the screens on a phone or in a browser.

**2026-12-30 — release 0.15.0 (MINOR): credit cards ("Kartu kredit")**
- Owner's flow: bills, an installment and one-off purchases go on a credit card each month; the month after, the card
  is paid from the main wallet. Decisions 2026-12-15 / 18 / 22 (a card is a wallet that goes below zero; paying it is
  a move; card bills recorded by themselves; the old debt is spending when paid; A1 installments; B1 match the
  statement; refunds lower their category; "Pay the card" on Tagihan) and mockup **option B** (the card's own screen).
  A new capability and a changed meaning of the balance and of All wallets: MINOR, with a migration
  (`20261222000000_cards.sql`, applied by the owner and recorded in the migration history).
- Read as (flagged to the owner): a card counts every purchase whatever its date (no "since" day); the opening debt
  sits on the latest statement on or before the day the card was added; a matched statement's printed total is what
  is "to pay"; the paying wallet in "left" is the main wallet; only the pay sheet splits off the old debt (a plain move
  into the card doesn't); the last 3 days before the statement day count as timing (a guess until a statement's
  lines are seen).
- Verified: typecheck, 394 tests (new: `creditCard.test.ts`, `cards.test.ts`, `cards.schema.test.ts`; backup v8), lint,
  expo-doctor 20/20, npm 10 `ci --dry-run`, `expo export` for Android and the web (no dev tools, no secret key), and
  the two-devices race on test account B against the real project. **Not verified:** the screens on a phone or in a
  browser.

**0.15.1 (2027-01-02): "Again" keeps the wallet.**

- Found while auditing the UI: `again` never passed the wallet (missed since wallets came in 0.7.0), so every copy
  landed in the main wallet; for a card purchase that lowered the wrong balance. Refunds lost their mark the same way.
  A fix only, no migration: PATCH. Copies made before are left alone (the owner can move them by editing).
- Read as (flagged to the owner): from an archived wallet the copy goes to the main wallet, as before.
- Verified: typecheck, 395 tests, lint, expo-doctor, npm 10 `ci --dry-run`, `expo export` for Android and the web (no
  dev tools, no secret key). **Not verified:** on a phone or in a browser.
