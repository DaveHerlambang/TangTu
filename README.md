# TangTu — Tanggal Tua

*Selamat Datang di Tanggal Tua* (Welcome to Tanggal Tua). **A private money tracker for one person (or a household), in
English and Bahasa Indonesia, on Android and in the browser.** Log where your money goes in categories you define,
keep your bank account, savings and cash apart, and see the month at a glance: what you spent, what came in and
what's left.

*Tanggal tua* ("old date") is what Indonesians call the last days of the month, when payday is still a week away
and the wallet is getting thin. TangTu is built for exactly that moment.

<p align="center">
  <img src="docs/screenshots/web/home.webp" alt="TangTu in a wide browser window: wallets and filters on the left, the month's summary, a quick-entry row and the ledger" width="68%">
  &nbsp;
  <img src="docs/screenshots/mobile/home.webp" alt="TangTu on a phone: the wallet pill, balance, spending and income, and today's transactions" width="24%">
</p>

**Private by design.** There is no TangTu server. Your data lives in **your own Supabase project** (free plan),
protected by Postgres row level security; you decide who may sign in. No ads, no analytics, no bank integrations,
no push notifications.

- Product spec: [`docs/SPEC.md`](docs/SPEC.md) — every rule (money, dates, periods, wording) is written down there first.
- Release history: [`CHANGELOG.md`](CHANGELOG.md) · Rules for contributors and AI agents: [`AGENTS.md`](AGENTS.md)

> The screenshots below use generated sample data ([`src/dev/mockData.ts`](src/dev/mockData.ts)): six months of
> believable spending, three wallets and their moves. They were taken from the web build; the phone screenshots are
> the same React Native screens at phone size, which is also what the Android app shows.

## Features at a glance

| | |
|---|---|
| **Fast logging** | Amount, category, done: a 5-second path with an in-app number pad, quick amounts and the most-used categories first. Undo on every save. |
| **Wallets** | Bank account, savings, cash… each with a starting balance. Switch wallets in one tap, or see all of them together. |
| **Move money** | Moving money between your own wallets changes their balances, not your spending, so the month's numbers stay honest. |
| **Your own months** | A "month" can start on payday (e.g. the 25th). Every screen uses the same period and one function for spent, income and left. |
| **Charts** | Where it went (ranked categories), is this month worse (6-month trend), and which days (daily spend with the average). |
| **Search** | By note or category, with date ranges and category filters, live as you type. |
| **Privacy** | Amounts start hidden behind an eye; they hide again when you leave Home or put the app away. |
| **Calm, not naggy** | The bell brings a month recap and a "tanggal tua is here" note in the last week. No streaks, no red shaming. |
| **Two languages** | English and Bahasa Indonesia, everything translated (including screen-reader labels). |
| **Six themes** | Dark, Pitch Black, Cherry Blossom, Light, Matcha and Iced Latte, all contrast-checked. |
| **Backup** | Export everything to a JSON file and restore it, all-or-nothing, with a 7-day "Undo restore". |
| **Web app** | Installs on an iPhone's Home Screen; on a laptop, a ledger layout with keyboard quick entry. |

## A tour

### Home

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile/home.webp" alt="Home screen"></td>
    <td width="33%"><img src="docs/screenshots/mobile/wallet-sheet.webp" alt="The wallet sheet"></td>
    <td width="33%"><img src="docs/screenshots/mobile/all-wallets.webp" alt="Home showing all wallets"></td>
  </tr>
  <tr>
    <td valign="top"><b>The month at a glance.</b> The month is the title (tap it to pick another). The summary card starts with the <b>wallet pill</b> and that wallet's <b>balance</b>, then this month's <b>spent</b> and <b>income</b>, what's <b>left</b>, and what was moved to other wallets. Below: top category, daily average, and every transaction grouped by day.</td>
    <td valign="top"><b>Switching wallets.</b> Tapping the pill opens a simple vertical list: each wallet with its balance, <b>All wallets</b> at the bottom, then Add and Manage. Only the shown wallet's balance is revealed; the others stay hidden until you pick them.</td>
    <td valign="top"><b>All wallets.</b> The balances add up, each row says which wallet it came from, and money moved between your own wallets shows as one line instead of counting twice.</td>
  </tr>
</table>

### Logging money

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile/add-number-pad.webp" alt="Adding an expense with the number pad"></td>
    <td width="33%"><img src="docs/screenshots/mobile/add-expense.webp" alt="An expense ready to save"></td>
    <td width="33%"><img src="docs/screenshots/mobile/move-money.webp" alt="Moving money between wallets"></td>
  </tr>
  <tr>
    <td valign="top"><b>The amount first.</b> Big and centred, like a payment screen. The in-app number pad has a <b>000</b> key and quick amounts (10.000 · 20.000 · 50.000 · 100.000), so rupiah amounts take a few taps.</td>
    <td valign="top"><b>Then the category.</b> Your categories, most-used first; "+ New" makes one from a template on the spot. Which wallet it's paid from, the day and an optional note sit on one line. Save is always enabled: pressed too early, it calmly shows what's missing.</td>
    <td valign="top"><b>Move money.</b> The third kind next to Expense and Income: <b>From</b>, a swap button, <b>To</b>, each with the balance after the move. It isn't counted as spending or income unless you turn that on in Manage wallets. (Balances are hidden here because you left Home: privacy by default.)</td>
  </tr>
</table>

### Search

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile/search.webp" alt="Searching for a note"></td>
    <td valign="top"><b>Search on Home.</b> Touch the field and the summary card gives way to one line with the results ("7 transactions · Rp 301.000 spent"). Search by note or category name in either language, narrow it with <b>date chips</b> (this month, last month, 3 months, all time, pick dates) and <b>category chips</b>. Results are live and grouped by day.</td>
  </tr>
</table>

### Charts

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile/charts.webp" alt="Charts: categories and the 6-month trend"></td>
    <td width="33%"><img src="docs/screenshots/mobile/charts-daily.webp" alt="Charts: spending per day"></td>
    <td width="33%"><img src="docs/screenshots/mobile/category.webp" alt="One category's month"></td>
  </tr>
  <tr>
    <td valign="top"><b>Where did it go?</b> Categories ranked by spending, with the amount and share ("Food & Drinks is 27% of your spending this month"). Below, <b>spent over the last 6 months</b>, with how this month compares so far. Charts follow the wallet you picked.</td>
    <td valign="top"><b>Which days?</b> A bar per day with a dashed average line, so the expensive weekend stands out. Tap a day to see its transactions.</td>
    <td valign="top"><b>One category.</b> Its total for the month and share of spending, its own 6-month trend, and its transactions. Step through months with the arrows.</td>
  </tr>
</table>

### Wallets

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile/wallets.webp" alt="Manage wallets"></td>
    <td width="33%"><img src="docs/screenshots/mobile/wallet-editor.webp" alt="Editing a wallet"></td>
    <td valign="top"><b>Manage wallets.</b> Each wallet with its starting balance, Add wallet, and the <b>Count moves</b> switch (off by default, so moving money to savings doesn't look like spending).<br><br><b>The wallet editor.</b> Name, <b>starting balance</b> (required, 0 is fine) and the day it's counted from, an icon and a colour. A wallet with transactions is <b>archived, never deleted</b>, so history stays intact.</td>
  </tr>
</table>

### Bell, settings and languages

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile/notifications.webp" alt="The bell's messages"></td>
    <td width="33%"><img src="docs/screenshots/mobile/settings.webp" alt="Settings"></td>
    <td width="33%"><img src="docs/screenshots/mobile/home-indonesian.webp" alt="Home in Bahasa Indonesia"></td>
  </tr>
  <tr>
    <td valign="top"><b>The bell.</b> In-app messages only, never OS notifications: the <b>month recap</b> (spent, income, the biggest purchase, categories higher or lower than usual), <b>"Tanggal tua is here"</b> in the last days of the month with what's left per day, the year recap and What's new.</td>
    <td valign="top"><b>Settings.</b> Categories, wallets, the day your month starts (e.g. payday), theme, language, backup and restore, and the account you're signed in with.</td>
    <td valign="top"><b>Bahasa Indonesia.</b> Every word on screen comes from a dictionary checked at compile time, so the two languages can't drift apart; a test fails if any text is written straight into a component.</td>
  </tr>
</table>

### Themes

<p align="center"><img src="docs/screenshots/themes.webp" alt="Home in the six themes: Dark, Pitch Black, Cherry Blossom, Light, Matcha and Iced Latte"></p>

Six themes, each with its own category colours, all checked for contrast by a test.

### The web app on a wide screen

From 960 px wide the web app switches to a ledger layout made for a keyboard and mouse.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/web/home-hidden.webp" alt="Wide layout with amounts hidden"></td>
    <td width="50%"><img src="docs/screenshots/web/home.webp" alt="Wide layout with amounts shown"></td>
  </tr>
  <tr>
    <td valign="top"><b>Amounts hidden by default.</b> Handy on a shared screen or in a café. The eye reveals only the wallet you're looking at.</td>
    <td valign="top"><b>The ledger.</b> Wallets and filters always on the left; the summary card; a <b>quick-entry row</b> (Tab between fields, Enter saves); then the table by day with Again, Edit and Delete on every row.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/web/quick-move.webp" alt="Quick entry moving money"></td>
    <td width="50%"><img src="docs/screenshots/web/filters.webp" alt="Filtering the ledger"></td>
  </tr>
  <tr>
    <td valign="top"><b>Move money from the keyboard.</b> Pick Move and the category field becomes From · swap · To.</td>
    <td valign="top"><b>Filters.</b> Type to search, pick a date range or a category; the summary card shows what the filters found.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/web/all-wallets.webp" alt="All wallets on the wide layout"></td>
    <td width="50%"><img src="docs/screenshots/web/charts.webp" alt="Charts on the wide layout"></td>
  </tr>
  <tr>
    <td valign="top"><b>All wallets.</b> Every balance revealed together, and each row names its wallet.</td>
    <td valign="top"><b>Charts</b> in a centred column, the same three as on the phone.</td>
  </tr>
</table>

### Signing in

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/mobile/sign-in.webp" alt="The sign-in screen"></td>
    <td valign="top"><b>No sign-up, on purpose.</b> Whoever runs the Supabase project adds the people who may sign in (and resets passwords) in the dashboard. The app remembers the last email, never the password, and stays signed in until you sign out.</td>
  </tr>
</table>

## How it's built

| Layer | What |
|---|---|
| App | [Expo](https://expo.dev) SDK 58, React Native 0.88, TypeScript (strict), [Expo Router](https://docs.expo.dev/router/introduction/) with file-based routes |
| UI | Reanimated, Gesture Handler, keyboard-controller, Nunito, Ionicons, a small in-house design system (one text component, themed tokens) |
| State | Zustand (preferences, persisted and validated like a backup file) |
| Data | [Supabase](https://supabase.com): Postgres with **row level security on every table**, `SECURITY INVOKER` SQL functions for search, balances and the all-or-nothing restore, append-only migrations |
| Web | react-native-web single-page export with platform twins (`*.web.ts`), PWA manifest and service worker, deployed on Vercel |
| Quality | `node:test` suites (200 tests), migrations tested on [PGlite](https://pglite.dev) (Postgres in WebAssembly), a live check against a real project on two test accounts, ESLint, `expo-doctor` |

Some decisions worth noting:

- **Money is an integer** (rupiah, no floats) and **dates are ISO UTC**; periods are computed in local time from a
  start day, and one function computes spent / income / left for every screen, so Home and Charts can never disagree.
- **The database enforces the rules**, not only the app: composite foreign keys keep a transaction from pointing at
  another account's category or wallet, and a restore replaces the account's data in one transaction or not at all.
- **Old backups always restore.** The file format has stayed `format: 1` since the first version; newer schema
  versions add tables, and each release is tested against the older files.
- **Versioning is strict semver** with a written release checklist ([spec §10](docs/SPEC.md)); every release has
  a developer changelog and user-facing "What's new" notes in both languages.

## Running your own TangTu

You need a computer with Node.js, a free [Supabase](https://supabase.com) account and a free
[Expo](https://expo.dev) account. About 20 minutes.

1. **Create a Supabase project** (the free plan is enough; pick the region closest to you, and keep the
   database password somewhere safe: step 2 asks for it). Free projects are paused after a week without use;
   if the app says it can't reach your data after a long break, resume the project in the Supabase dashboard.
2. **Get the code and create the tables.** In this folder:
   ```bash
   npm install
   npx supabase init          # once: the CLI's local settings (answer "N" to the editor questions)
   npx supabase login         # opens the browser
   npx supabase link          # pick your project, then type its database password
   npx supabase db push       # creates the tables from supabase/migrations
   ```
   The CLI's own files (`supabase/config.toml`, `supabase/.temp/`) stay on your computer; git ignores them.
   Never change the tables in the dashboard's SQL or table editor: later updates would fail. Leave Project
   Settings → Data API → "Max rows" at 1000 or more: the app reads long lists in pages of 1000.
3. **Close the door.** In the dashboard: Authentication → Sign In / Providers → turn **off** "Allow new users to
   sign up". Then Authentication → Users → **Add user → Create new user** for each person who may sign in
   (email + password, with **Auto Confirm User** ticked, or the sign-in is refused until the email is
   confirmed). There is no sign-up and no password reset in the app: you add people and reset passwords here.
4. **Connect the app.** Copy `.env.example` to `.env` and fill in your project's URL and **publishable** key
   (Project Settings → API keys, `sb_publishable_…`). Never use the secret key (`sb_secret_…`): it can read
   everyone's data and must not be in the app.
5. **Build the Android app** (an APK you install on your phone). Put the same two values in your Expo project's
   environment variables (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), then:
   ```bash
   npx eas-cli@latest build -p android --profile preview
   ```
   Install the APK and sign in with a user from step 3.
6. **The web app (for iPhone, or any browser).** Import this repository (or your fork) into
   [Vercel](https://vercel.com) as a new project; `vercel.json` already sets the build. In the Vercel project's
   Settings → Environment Variables add the same two values (`EXPO_PUBLIC_SUPABASE_URL`,
   `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), set the production branch to `master`, and deploy. On an iPhone, open
   the address in Safari → Share → **Add to Home Screen**: TangTu opens like an app. On a laptop, a wide window
   shows a ledger layout with a keyboard quick-entry row (Tab between fields, Enter saves).

**Coming from the offline version (0.4.x)?** Install 0.5.0 over it and sign in: the app finds the data on the
phone and offers to move it to your account (the copy on the phone is left as it was). Exporting a backup in
0.4.x and restoring it in 0.5.0 works too.

**No CLI? Use your own fork and Supabase's GitHub integration instead of step 2:** fork this repo, then in the
dashboard Project Settings → Integrations → GitHub → Authorize, pick your fork, working directory `.`, turn on
"Deploy to production" (production branch `master`), leave "Automatic branching" off. Every push to `master`
applies new migrations; push once after enabling it to create the tables.

**Updating later:** when a release says it has a new migration, run `npx supabase db push` (or push the update
to your fork with the GitHub integration on) before installing it.

## Developing

```bash
npx expo start                      # dev client; add --go for Expo Go; press w for the web app
npx expo export --platform web      # the web app into dist/ (what Vercel runs)
npm run typecheck && npm test && npx expo lint
npm run test:live                   # optional: the data layer against your project, on two TEST accounts (see the file's header)
```

The dev tools' mock data and "Nuke" replace the **signed-in account's** data: use them only signed in to a test
account (or a separate project), never your own.

## License

[MIT](LICENSE) © 2026 David Putra Herlambang. You may use, change and share the code, including running your own
TangTu, as long as the copyright notice stays with it. The libraries TangTu uses keep their own licenses.
