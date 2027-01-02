# Changelog

All notable changes to TangTu, newest first. Format: **NEW / CHANGED / FIXED / REMOVED / UNDER THE HOOD**.
Versioning rules live in [`docs/SPEC.md`](docs/SPEC.md) §10. Add an entry here with every release.

---

## 0.15.1 — 2027-01-02

**FIXED**
- "Again" put every copy in the main wallet, so repeating a card purchase lowered the main wallet instead of adding to
  the card, and repeating a refund recorded a normal expense. The copy now keeps the wallet and the refund mark; from an
  archived wallet it goes to the main one. Copies made before this release are not changed.

**UNDER THE HOOD**
- `repeatInput` in `transactionsRepository.ts` (tested) decides what a copy carries; no migration.

## 0.15.0 — 2026-12-30

**NEW**
- Credit cards (SPEC §4 "Kartu kredit", owner 2026-12-15 / 18 / 22, mockup option B). A card is a wallet kind (chosen
  on Add, never changed, never main, no starting balance) with a statement day, days until due, an optional limit and
  the debt already on it. Its balance goes below zero and shows as "Owes Rp X"; All wallets is money minus what the
  cards owe (old debt included).
- Paying the card is a move (from the main wallet by default); no move out of a card. The part that pays the old debt
  is an expense from the paying wallet (`old_debt_card_id`); once the old debt is paid, TangTu offers to archive its
  category.
- The card screen `wallet/[id]`: owed now with the limit, the latest statement (total, due day, to pay, Pay from Main
  wallet, Match the statement), the running cycle, installments. Opened from Home's "Owed now" (phone) / "Open the
  card" (wide), Manage wallets, Tagihan and the bell.
- Card bills are recorded by themselves (`useCardBills`, on open and on coming back, at most every 5 minutes) through
  `record_bill_dues`, with a toast + Undo and a bell message (`card_recorded`, opens the card).
- Installments: a monthly card bill with a price and a number of months; the remainder goes on the first part; ends
  after the last part.
- Match the statement (B1): the printed total; the last 3 days before the statement day are timing; a money
  difference is one expense (or refund) in "Card difference" / "Selisih kartu", saved with the statement in one call
  (`match_card_statement`).
- Refunds: an expense marked as a refund counts as minus in Spent, its category and the balance; rows show "+" and
  "Refund".
- Tagihan: "Pay the card" on each statement's due day (Pay opens the card's pay sheet), outside the period's bill
  total; card bills have no Pay. The main wallet's "left" (phone and wide Home) keeps back what is still to pay.
- The transaction form: which statement a card purchase goes on; a "pay the card" expense hint with "Make it a move to
  the card" (once no old debt is left); a move into a card comes from the main wallet; Refund switch on expenses.

**FIXED**
- "Month starts on" offered days 1–30 only, so 30 looked like the end of the month and a month with 31 days switched a
  day early (30 Dec already showed January). The grid now has 31, the same choice as "Last day of the month", and the
  note says 30 is always the 30th. The period maths didn't change; a saved 30 stays 30.

**UNDER THE HOOD**
- Migration `20261222000000_cards.sql` (applied by the owner and recorded in the migration history): `wallets.kind`
  and card terms, `moves.from_wallet_kind` (no move out of a card, by a foreign key), `transactions.refund` /
  `old_debt_card_id`, a unique index on a bill's due day, `bills.installment_*` / `recorded_through`,
  `card_statements`, `record_bill_dues`, `match_card_statement`, refunds in `wallet_balances`, the old debt in
  `account_money_total`, and a 9-argument `replace_all_data` (the 8-argument one still works).
- Backups: `schemaVersion` 8 (cards, old debt, refunds, installments, recorded-through days, `CardStatements`); 7 and
  older restore with none; 0.14.x refuses an 8.
- New `src/utils/creditCard.ts` (statement days, the cycle, owed, statements, installments, dues), `cardText.ts`,
  `cardsRepository.ts`, `CardPaySheet`, `CardMatchSheet`, `useCardBills`; `summary.ts` counts refunds as minus
  (`spendOf`); `bills.ts` `dueAmount` / `unrecordedDues`.
- Tests: `creditCard.test.ts`, `cards.test.ts`, `cards.schema.test.ts` (PGlite: the rules, row level security, the
  cursor, restores), backup v8. The two-devices race (five `record_bill_dues` calls at once) was run on test account B
  against the real project: each due day recorded once.
- Dependencies back in line with SDK 58 (`expo-doctor` flagged them): `expo` 58.1.5, `expo-router` 58.1.2,
  `expo-linking` 58.0.18, `expo-sharing` 58.0.25, `expo-splash-screen` 58.0.16, `expo-sqlite` 58.0.20.

## 0.14.6 — 2026-12-18

**CHANGED**
- On the web, rows, cells, pills and round buttons now answer a mouse: the fill turns a step darker on hover, the way it
  does when pressed (audit T8). Nothing changes on a phone.

**UNDER THE HOOD**
- `Touchable`'s style and children callbacks get `{ pressed, hovered }` (`hovered` from `onHoverIn` / `onHoverOut`, web
  only); about 45 fill-on-press styles read it. New token `radius.xl` (28, the sheet's corner) and `SCRIM` (the veil behind
  a sheet or dialog) replace loose values in `BottomSheet` and `DialogHost` (audit T9).
- Audit decisions (owner, 2026-12-18): the Home summary card (I11/T5) and the per-transaction cards on Home (T6) stay as
  they are, on purpose.

## 0.14.5 — 2026-12-18

**CHANGED**
- The money colour is only for money (audit T7): a Settings row's value (the language, the theme, the start day) is
  muted grey instead of cyan or gold, and What's new's three section headings no longer wear three colours (one of them
  under 4.5:1 in the pastel themes): they share one marker.

## 0.14.4 — 2026-12-18

**CHANGED**
- Charts' cards have a real title (audit T3): "Where it went", "Spent per day" and "Spent, last N months" are bold 15 in
  the text colour (they were grey 12), and the sentence under them is quieter body text instead of a bold line, so the
  title leads. Screen readers hear them as headings.
- On Home's summary, Balance, Spent and Income are 13 bold (were 12 regular), phone and wide.

## 0.14.3 — 2026-12-18

**CHANGED**
- One way to show a press (audit T2): nothing dims any more (it was 0.5 to 0.85, which read as "disabled"). A thing with a
  fill turns the fill a step darker (the wallet pill, the wide Home's filter rows, soft buttons); everything else
  shrinks a little (cards and rows 0.985, buttons, chips and the round + 0.97, text links 0.96). Disabled is one
  dimming, 0.4, in buttons, settings rows, the calendar's unavailable days and used categories.

**UNDER THE HOOD**
- New `src/theme/press.ts` (`pressScale`, `PRESS_SCALE`, `DISABLED_OPACITY`); about 30 hand-written press styles
  now use it.

## 0.14.2 — 2026-12-18

**CHANGED**
- One round icon button, `IconButton` (audit T1): 36 with a 44 target, or 44, in place of six hand-made sizes (32,
  34, 36, 40, 44, 48) and three press styles. Month arrows, the bell and gear, the share and stepper buttons, What's
  new's arrows, the move swap and the backup delete all use it; a press makes the fill a step darker.
- The Home summary's first row is one height: the eye (now round) and "Details" are 44 high like the wallet pill
  beside them (they were 22). Same on the wide Home.

**UNDER THE HOOD**
- New `IconButton` and `DetailsPill`; `CalendarGrid`'s private icon button removed; `AmountsToggle` lost its unused
  `button` / `pill` variants.
- Dependencies back in line with SDK 58 (`expo-doctor` flagged them): `expo` 58.1.4, `expo-router` 58.1.1,
  `react-native-worklets` 0.13.3 (patch bumps, via `npx expo install --fix`).

## 0.14.1 — 2026-12-15

**CHANGED**
- A new toast (the owner's option B of three designs, "Pulau ringkas"): a small dark capsule at the top centre that
  hugs its content, with an icon (done, deleted, archived), the message and **Undo** with a ring that shows the time
  left. Hold it to stop the clock, push it up to close it. Calm in Pitch Black (a raised grey, no light pill).
- With a screen reader on, a toast with Undo stays until it is closed (it used to go after 5 s).
- Text fields show their edge (`outline`, it was nearly invisible) and focus, radio buttons, checkboxes, today's ring
  and the bell's "new" line use `primaryText`: the pastel `primary` was under 3:1 in Cherry Blossom, Matcha and
  Iced Latte (audit I1, I2).
- Buttons grow with large text instead of cutting the label; small buttons and the quick-amount chips are 44 to the
  finger (I3, I4). The date leaf's month is 12 px in ordinary letters (was 9 px capitals); tab labels are 12 (I5, T4).
- While a screen loads for the first time, Home, Charts, Patungan and Tagihan show calm placeholder cards instead of
  an empty screen or zeros (I9).
- A search with no results offers "Search all time" and "Every category" (I14).
- Pull to refresh on Patungan and Tagihan (I15).
- One "add" button: Patungan and Tagihan get Home's round **+** at the bottom right (hides on scroll) in place of the
  small "New" button at the top right (I10).
- A sheet's handle now drags down to close it (I8).
- Screen readers: titles and section names are headings, a transaction row offers Again / Edit / Delete as actions,
  and a new bell message says "New" (I6, I13, I1).

**FIXED**
- Bill calendar: every day is a soft **square** tile, so the days no longer run together (the grid wasn't visible,
  notably on an iPhone, and tall tiles looked bad); today is its number in gold, bold (no pill), so the logo gets
  the room and sizes to the tile; the selected day is a step darker with its ring.

**UNDER THE HOOD**
- `toastColors()` and `TOAST_ICON_COLORS` in `themes.ts`, shared by `ToastHost` and the contrast test; `toastAction`
  for Dark and Pitch Black is now their `primaryText`; `showToast({ kind })`; the literal check skips `kind`.
- New `AddFab`, `LoadingCards`, `SearchNoResults`, `useRefreshControl`; `Button` heights are minimums. Removed unused
  `SwipeToDelete`, `ProgressRing` and the `accentAlt` text tone (I12).

## 0.14.0 — 2026-12-15

A bill calendar: every bill of the period on a calendar, paid as an expense in one tap, and "left" counting the ones
not paid yet. MINOR: a new capability and a changed meaning of "left". **Migration** `20261215000000_bills.sql` (a
new table, two columns on `transactions`, new versions of `put_share` and `replace_all_data`): apply it before using
this version; export a JSON backup first. Backups are now `schemaVersion` 7.

**NEW**
- A **Tagihan / Bills** tab between Patungan and Charts (the owner's option A of three designs): what's not paid yet
  of the period's total, a calendar of the period (day number top left, today in a small pill, the first bill's logo with
  "+N" for more, a dot for a late one, dimmed when paid), the selected day's bills with **Pay** and **Edit** (or "See
  the transaction"), and every bill with its next due day.
- A bill editor: name with the service logo, amount, weekly / every 2 weeks / monthly / yearly, first due date,
  wallet and expense category (both optional). A bill with payments is ended, one without is deleted (confirm, Undo).
  Monthly bills on the 29th–31st fall on the last day of shorter months.
- **Pay**: one expense transaction linked to the bill and the due day, with Undo; deleting it opens the day again.
- A shared subscription can **Show in Bills** (a switch in its editor): its price on the calendar every billing day.

**CHANGED**
- **"Left" = income − spent − bills not paid yet** in the period (late ones included; none for a period that is over;
  per wallet when one is shown). Home and the wide Home say how much of it is bills; the bell's "tanggal tua" uses it.
- Backups (`schemaVersion` 7) carry the bills and the payments' links; the backup confirm and the restore review
  count bills. Older files restore with none; 0.13.x and older refuse a 7 as newer.

**UNDER THE HOOD**
- Table `bills` (row level security; a bill of its own or a share's, checked by the schema), `transactions.bill_id` /
  `bill_due` (an expense only), `put_share(…, p_bill)` and an 8-argument `replace_all_data` (the 7- and 4-argument
  ones still work and clear bills). `src/utils/bills.ts` (pure: due days, states, totals, `billsStillDue`),
  `withBills` in `summary.ts`, `src/db/billsRepository.ts`, `BillCalendar`, `BillPaySheet`, routes `(tabs)/bills` and
  `bill/edit`. New error codes `bill.nameEmpty`, `bill.amount`, `bill.notFound`, `bill.notReady`; before the migration
  shares still load and Home counts no bills.

---

## 0.13.0 — 2026-12-13

Backups kept in the account's own Database, with a history to pick from; a JSON file is still possible. MINOR: a new
capability. **Migration** `20261213120000_backups.sql` (a new table and function): push it before using this version
(`npx supabase db push`, or the GitHub integration on `master`); export a JSON backup first.

**NEW**
- Settings → Your data → **Backup** opens the new Backup screen (the owner's option B of three mockups): **Back up now
  to the Database**, and every backup newest first with a round selector. The bar at the bottom saves the picked
  backup as a JSON file, restores it, or deletes it (asks first, then Undo). "Use a JSON file" restores from a file or
  saves the data now as a file.
- Every backup the user starts asks first: what will be saved, and that the backup lives in the same Database as the
  data (so a JSON file now and then is still wise).
- **Check first** before every restore (of a backup or a file): each kind of row now and after, the transactions
  that will be gone, that the current data is backed up first, and an "I understand" tick before the button works.
- An automatic backup every 14 days (when the newest is that old, or there is none), with a toast; backups older than
  60 days are removed when a new one is saved. Before every restore the current data is saved as a backup too.

**CHANGED**
- Settings' "Export backup" and "Restore from backup" rows became the one **Backup** row ("Last: 2 days ago ·
  automatic every 14 days"); "Last" is now the newest backup in the Database, and the "Did you save the backup?"
  question after an export is gone. The data footer says "Database".

**UNDER THE HOOD**
- Table `backups` (row level security: read, add, delete; never changed) and `save_backup` (saves and removes the
  ones older than 60 days in one transaction). `src/utils/backupHistory.ts` (pure, tested: counts, when the automatic
  one is due, the review rows, names), `src/db/backupHistoryRepository.ts`, `src/hooks/useAutoBackup.ts`, routes
  `backups` and `backup/restore`. `restoreBackup` saves a `before_restore` backup after the safety copy and refuses
  if it can't. New error codes `backup.notFound`, `backup.notReady`. Tests: 320 (the migration on PGlite included).

---

## 0.12.0 — 2026-12-13

Send a shared subscription's bill as a picture: one card for the whole group, or one for a member, through the share
sheet (WhatsApp or anything else). MINOR: a new capability. No migration; the Android app needs a new build (a native
module was added).

**NEW**
- On a shared subscription, a **Send the bill to the group** button under the totals opens **Send the bill** with
  the card for the whole group: a band in the service's colour (the month, the name, the price and billing day, what
  is still to collect), then every member with the months they owe and the amount, or "Paid", and a "TangTu" footer.
  The owner chose this look (option C of six mockups) and asked for calm words for everyone, no bank account on it.
  It is a button in the screen, not a header icon, because iOS 26+ puts header icons in a grey glass capsule.
- Each member row has its own share button: the card for that member (what they owe and for which months, their last
  five billed months as ticks and open rings, their amount a month and next bill).
- The screen shows the card before sending; the picture is made as soon as it is on screen and **Share picture** opens
  the share sheet (the phone's, or the browser's where it can share files; otherwise the picture is downloaded).

**CHANGED**
- A shared subscription's Edit button moved from the header to a labelled Edit pill beside its name, for the same reason
  (on iOS 26+ even a single header icon sits in a glass circle).

**UNDER THE HOOD**
- `src/utils/shareCard.ts` (pure, tested): what each card shows (`groupCard`, `memberCard`), the band colour (the
  service's own, darkened only until white text reads at 4.5:1; without a logo the name's tint ink), the logo tile on
  the band and the file name. `src/components/ShareBillCard.tsx` draws both cards in a fixed light look whatever the
  theme. `src/platform/shareImage.ts` / `.web.ts`: capture with `react-native-view-shot` (6.1.1; on the web through
  `html2canvas-pro`) and share with `expo-sharing` / the Web Share API. New route `share/card` (modal, singular per
  share and member). New error codes `share.picture`, `share.noSharing`. Tests: 303.

---

## 0.11.2 — 2026-12-13

A README demo for Shared subscriptions (Patungan), the sample data gets shared subscriptions too, and a small fix in the
web app's title bar. PATCH: no new capability, no migration.

**FIXED**
- Web app: opening a shared subscription, a category or a day flashed the route's file name ("share/[id]",
  "category/[id]") in the title bar until the screen had loaded and set its own title. These screens now have an empty
  title until then (the same as the error and not-found states already did).

**UNDER THE HOOD**
- README: two more GIFs, `shares-web.gif` and `shares-phone.gif` in `docs/screenshots/demos/` (about 18 s, 1.0 and
  1.3 MB): the Shared tab, a subscription and its members, a member paying (with Undo), and a new subscription whose
  name finds the logo and whose member starts three months back. Under `## More demos`; the sample-data note now says
  it includes three shared subscriptions.
- `src/dev/mockData.ts` (dev only) now builds three shared subscriptions (Netflix Premium, Spotify Premium Family,
  YouTube Premium Family) with ten members at different points: paid up, one or three months behind, a price change,
  a member who joined late, one not billed yet. Their payments are income in the main wallet. A test checks the file
  validates and that every payment points at one of its members. Tests: 288.
- Recorded from the web export on test account B (mock data replaced, as for 0.10.1); the clip ends in the state it
  started in (the payment is undone, the new subscription is never saved).

---

## 0.11.1 — 2026-12-13

"Billing starts" for shared-subscription members, and the keyboard no longer hides fields in the web app. PATCH: a
polish of 0.11.0 and a fix. No migration.

**NEW**
- Each member of a shared subscription has a **Billing starts** row that opens a list of months ("Nov 2026 · 2 months
  unpaid"): pick the first month they haven't paid and every month from there counts as owed. Works on an existing
  member too, as long as they have no payments. Before, only a new member had two unlabelled arrows.

- 36 more service logos, so 41 in all: Apple Music, YouTube Music, TIDAL, Deezer, HBO Max, Max, Apple TV, Paramount+,
  Crunchyroll, Twitch, PlayStation, Apple Arcade, Google Play, iCloud, Google Drive, Dropbox, Notion, Figma, Zoom,
  Grammarly, GitHub Copilot, Perplexity, Cursor, Duolingo, Medium, Substack, Patreon, NordVPN, ExpressVPN, Surfshark,
  Proton, Proton VPN, 1Password, Telegram, Discord and X. Services Simple Icons doesn't have (Disney+, Prime Video,
  ChatGPT…) keep the letter badge.
- Typing "YouTube Music" finds YouTube Music rather than YouTube; names that are also plain words (Max, Medium,
  Notion, X…) only count at the start of the name. Black logos sit on a white tile in the dark themes.

**FIXED**
- Web app on the iPhone: besides the note, other fields were still covered by the keyboard (a wallet's starting
  balance, a category's or a member's name and amount, the shared-subscription price, the sign-in password). The
  focused field now scrolls into the part of the screen the keyboard leaves visible, again if the keyboard's toolbar
  changes height between fields. Bottom sheets (the icon search) lift above the keyboard.

**UNDER THE HOOD**
- `fieldScrollDelta` and `keyboardInset` in `src/utils/keyboardFit.ts` (pure, tested); `keyboardViewport.web.ts`
  reveals the focused field and exposes `useKeyboardInset()` (0 on the phone); `BottomSheet` uses it; `ChoiceSheet`
  takes a `maxHeight` for long lists. Tests: 287.
- `src/brands/logos.ts` generated from Simple Icons 16.40.0 (paths, colours, source and guideline links);
  `matchBrand` takes the longest phrase and has "first words only" names; `brandSuggestions` is capped at 4; `logoTile`
  picks the tile a logo is drawn on (a test covers every logo on every theme); `src/brands/NOTICE.md` lists all 41.
- Not checked on a device: the web changes were reasoned from how Safari treats the pan and fixed layers, with the
  numbers unit-tested; the owner's iPhone is the proof.

---

## 0.11.0 — 2026-12-13

Shared subscriptions ("Patungan"): keep track of what family members owe you for a plan you pay, and record their
payments. MINOR: a new capability. **Has a migration: export a backup, then apply it (`npx supabase db push`) before
using 0.11.0.** Backups made by 0.11.0 can't be restored by 0.10.x or older.

**NEW**
- A third tab, **Shared / Patungan**, between Home and Charts: each shared subscription with what's still to collect
  and who owes ("Budi · 3 months"), the total on top, ended ones below.
- A subscription has a name, a price a month, slots, a billing day (29–31 fall on the last day of a shorter month),
  the wallet and income category its payments go into, and members (names only). Each member's amount is set by
  hand; the editor suggests price ÷ slots, rounded down, and shows what's left as your part.
- Dues grow on their own on each billing day: "Not paid since 12 Oct · 3 months · Rp 52.500". **Paid** settles every
  month owed, or fewer, oldest first, as one income transaction in the chosen wallet and category with a note
  ("Spotify Premium Family · Budi · Oct – Dec 2026") and Undo. Deleting that transaction opens the months again.
- The service is picked by typing its name: the badge turns into the service's logo as soon as the name says it
  (Spotify, YouTube, Netflix, Claude, Google Gemini), suggestions finish the name, and "Use the first letter instead"
  keeps a monogram.
- The bell names who hasn't paid once a bill comes ("Spotify Premium Family · bill 12 Dec / Not paid yet: Budi
  (3 months), Sari (1 month)"), in the app only; tapping it opens the subscription.

**CHANGED**
- Three tabs instead of two. A changed member amount counts from their next bill; a member with payments leaves
  after their last month instead of being deleted; a subscription with payments is ended (and can start again)
  instead of deleted.
- Backups: `schemaVersion` 6 with `Shares`, `ShareMembers`, `ShareAmounts` and each payment's link to its member.
  Older backups restore as before, with no shares.

**UNDER THE HOOD**
- Migration `20261213000000_shares.sql`: `shares`, `share_members`, `share_amounts` with row level security and
  composite foreign keys; `transactions.share_member_id` / `share_months` (income only, `on delete restrict`);
  `put_share()` saves a share and its members in one call (also Undo, same ids); a 7-argument `replace_all_data`
  (the 4-argument one now calls it).
- `src/utils/shares.ts` (pure: bill dates, dues, payments oldest first, amount history, the note, logo matching, the
  bell's note), `src/db/sharesRepository.ts`, `ShareBadge`, bell kind `share_due`. Logos in `src/brands/` with
  `NOTICE.md` (third-party trademarks, outside the MIT license; Simple Icons 16.40.0).
- Tests: shares logic (25), schema on PGlite (RLS, restrict, restore with new ids), backup v6, the bell's text; a
  live test for shares in `npm run test:live`.

**Self-hosters:** run `npx supabase db push` (or push to your fork with the GitHub integration on) before installing
0.11.0; without the migration the Shared tab can't load and saving a payment fails.

---

## 0.10.2 — 2026-12-12

The note stays above the keyboard on the iPhone. PATCH.

**FIXED**
- Web app (iPhone, iOS 27): tapping the note after typing an amount let the keyboard and its new toolbar cover the
  note row. While a keyboard is open the page now fits the part of the screen it leaves visible, so the day, the note
  and Save sit right on top of the keyboard, whatever the toolbar's height.

**UNDER THE HOOD**
- `src/platform/keyboardViewport(.web).ts`: web-only `visualViewport` fitting, installed from the root layout, with
  `useKeyboardFitted()` (always false on the phone); the rule is the pure `keyboardFitHeight` in
  `src/utils/keyboardFit.ts`, with 6 tests. react-native-keyboard-controller does nothing in a browser, which is why
  the phone's `KeyboardStickyView` never helped there.
- Dependencies: Expo SDK 58 patch updates from `npx expo install --fix` (expo 58.1.3, expo-router 58.1.0,
  react-native 0.88.2, react-native-screens 4.31.0, expo-dev-client, expo-sqlite, expo-status-bar), so `expo-doctor`
  passes again; lockfile re-synced with npm 10. The next APK picks up the native ones.

---

## 0.10.1 — 2026-12-05

The README shows the app moving, one short clip per feature, and one small fix in Categories. PATCH.

**FIXED**
- Categories: pressing Done right after dropping a category in Reorder now still offers the "Order saved / Undo"
  toast (Done compared the order against the one before the drop, which a drop had not changed in the screen's own
  state; it now remembers the order the last drop produced).

**UNDER THE HOOD**
- README: ten GIFs in `docs/screenshots/demos/` (`<feature>-web.gif` and `<feature>-phone.gif` for expense, income,
  wallets, search and charts; 10-17 seconds each, 0.6-1.3 MB, 7.8 MB together), recorded from the web export on a test
  account with the mock data. The expense pair opens the README under `## Demo`; the other four are under
  `## More demos`, before the screenshot tour, which stays as it was.
- README: tidied for people reading the repository for the first time: badges, a "What this project shows" section
  (spec first, private backend, correctness, two platforms, interaction craft, accessibility), the sample-data note
  next to the demos, and the stale test count updated (236).

---

## 0.10.0 — 2026-12-05

Put wallets and categories in your own order, and write a note without closing the number pad. MINOR: new
capabilities. No migration (both tables already had `position`).

**NEW**
- Wallets can be reordered: drag the grip (≡) on the right of a wallet, on the phone or with the mouse on the web
  (or ↑/↓ on a focused grip). Each move is saved with Undo. The main wallet always stays first. Every wallet list
  follows the order.
- Categories have a Reorder mode: "Reorder" at the top right turns them into a grid of tiles; hold one a moment and
  drag it. Done ends it, with Undo for the whole round.

**CHANGED**
- The day and the note moved to the bottom of the transaction form, right above the number pad and Save, so a note
  can be typed straight after the amount. The day is now a small calendar leaf (month and day) beside the note
  instead of a "Today" chip that squeezed it.
- Manage categories no longer has a drag grip on each row: dragging only happens in the Reorder mode, so scrolling
  can never move a category by accident.

**UNDER THE HOOD**
- `reorderWallets` (positions of the non-main wallets); `SortableGrid` (the tile grid); `SortableList` gains an
  immediate grip, a wider grip, named screen-reader labels, adjust actions and arrow keys, and follows its parent's
  order so Undo shows at once; the drag arithmetic lives in `utils/reorder.ts` with tests.
- Expo SDK 58 patch updates: expo 58.1.1, expo-router 58.0.34, expo-file-system 58.0.16.

---

## 0.9.1 — 2026-12-02

**FIXED**
- A theme (or any setting) changed just before closing the app is saved to the account: 0.9.0 waited 0.8 s before
  saving, so an iPhone app closed right after picking a theme never sent it, and the reinstalled app came back with
  Dark. Now a change is saved at once, and a pending one is sent when the app goes to the background.

---

## 0.9.0 — 2026-12-02

Preferences follow the account, and smoother scrolling on the phone. MINOR: a new capability. No migration.

**NEW**
- The theme, language, "Month starts on" and "Count moves" are saved to your account and come back on any device
  after signing in: an iPhone Home Screen app removed and added again keeps Pitch Black and the last day. A change on
  one device reaches the others the next time they open; the newer change wins.

**FIXED**
- Scrolling on the phone: a scroll that started on a transaction row didn't move the list in the web app (each row
  blocked it), and rows opened on the slightest sideways drift. Now the list always scrolls, a row opens only on a
  clear sideways swipe, only one row is open at a time, and it closes when you scroll or tap it.

**UNDER THE HOOD**
- `SwipeActions` is TangTu's own (react-native-gesture-handler 3.3's swipeable row left `touch-action: none` on every
  row on the web).
- Kept in the signed-in user's metadata in your own Supabase project (`tangtu_prefs`), validated like a backup's
  preferences; device marker `prefsUpdatedAt`. `utils/prefsSync.ts`, `db/prefsRepository.ts`,
  `hooks/usePrefsSync.ts`. Tests: 231.

---

## 0.8.1 — 2026-12-01

**CHANGED**
- The bell's detail sheets show figures instead of one long paragraph: number tiles like Home's summary card, the
  top categories as bars like Charts, the biggest purchase in its own card, "higher / lower than usual" as chips,
  and the period labelled. "Tanggal tua" shows what's left, about per day and how far the period has gone; the year
  recap its biggest and quietest month; a restored backup its dates, with the undo date highlighted.

**FIXED**
- On the last day of a period, "tanggal tua" no longer says "about Rp X a day" with the same amount as what's left.

**UNDER THE HOOD**
- `activityDetail` (utils, pure) and `ActivityDetailView` (component). Tests: 225.

---

## 0.8.0 — 2026-11-30

15-digit amounts, four more category colours, long amounts that fit, and "Last day of the month". MINOR: a new
capability (amounts up to 999 trillion). **Has a migration: apply it (after a backup) before using 0.8.0.**

**NEW**
- Amounts up to 15 digits (Rp 999.999.999.999.999; 12 before). From a billion up, the add form shows the amount in
  words, large ("Rp 125,4 triliun" / "Rp 125.4 trillion"), with the exact number under it; the wide quick entry
  shows the words under its row.
- Four more category colours (12): red, lime, indigo and magenta, in the same soft style; the picker is two rows of
  six around the colour wheel.

**FIXED**
- A long amount is no longer cut off: in the add form, the 9th digit on turned "Rp 200.000.000.000" into
  "Rp 200.000.0…" on the web. The "Rp" is smaller and the number steps down (44 → 30 px) to fit the screen, down to
  320 px wide. Home had the same problem with big totals ("Rp 200.005.89…") and fits them too.

**CHANGED**
- The start-day sheet has "Last day of the month" under the grid (1–30), for pay on the last day: 31 Oct starts
  November, 30 Nov starts December. It is start day 31, which always did this; nothing stored changed.
- The start-day setting explains itself with real dates, in the theme's colour: the button lists the next start
  days ("Starts 30 Nov, 31 Dec, 31 Jan, 28 Feb…") and the Settings row shows the period in force ("This period:
  30 Nov – 30 Dec"); the sheet's text is one short line plus a note for days 29 and 30.

**UNDER THE HOOD**
- `entrySize` / `splitEntry` (money.ts), `fitFontSize` (utils/fitText.ts), `AmountText` fits on the web;
  `AppText` exports `variantFontSize`; `formatPeriodStarts` (format.ts).
- Everything an account holds must stay within what JavaScript adds up exactly (Rp 9.007 trillion): a save that
  would pass it is refused calmly, and so is a backup over it. Migration `20261130000000_money_total.sql`
  (`account_money_total()`), `moneyRepository`; skipped until the migration is applied.
- `TINT_PICKER_ORDER` (the picker's layout) apart from `TINT_ORDER` (the order new categories take).
- `compactAmount`, `formatCompactNumber`, `fitsExactTotal`, `MAX_EXACT_TOTAL` (money.ts). Tests: 217.

---

## 0.7.2 — 2026-11-29

The README becomes a public project page. PATCH: nothing changes in the app.

**UNDER THE HOOD**
- README: what TangTu is, its features, a tour of 23 screenshots (phone and wide web, six themes, Bahasa
  Indonesia) with an explanation for each, and how it's built; the self-hosting and developing sections stay.
- Screenshots in `docs/screenshots/` (WebP, 1.1 MB), taken from the web export on a test account filled with mock
  data.
- `LICENSE`: MIT, copyright David Putra Herlambang (it was the Expo template's file, copyright Expo; Expo keeps a
  "portions" line for the template the project started from); `package.json` says `"license": "MIT"`; the README
  has a License section.
- Dev mock data has wallets: the main one, Savings and Cash with starting balances, the salary into the main
  wallet, moves to Savings on payday and to Cash every other week, coffee and the commute paid in cash. Tests: 200.

---

## 0.7.1 — 2026-11-29

**CHANGED**
- The wallet switcher is a larger pill at the top of Home's summary card, next to the balance; on Charts it sits
  under the month. The month header is back to "TangTu" / "Charts" over the month, and "This month" labels Spent
  and Income.

---

## 0.7.0 — 2026-11-29

Wallets. MINOR: a new capability that changes what Home's numbers mean.

**NEW**
- **Wallets**: several per account (bank, savings, cash…), each with a name, icon, colour and a required starting
  balance (0 is fine) counted from a chosen day. The app opens on the main wallet; the period header's caption is
  the wallet switcher (a vertical sheet with each balance, **All wallets** at the bottom, Add and Manage).
  Home, Charts, a category, a day and search follow the shown wallet.
- **Move money**: a third kind (Expense | Income | Move) with From · swap · To and the balance after, plus a
  "Move money" button on Home; Undo; moves appear on their days and open their own editor.
- **Balance** at the top of the summary card; a line with what moved this period.
- **Manage wallets** (Settings → Wallets): edit, add, archive / restore (a used wallet is archived, an unused one
  can be deleted; the main one stays), and **Count moves** (off by default).
- Wide web layout: wallets at the top of the left panel, balances hidden behind the eye (it reveals only the shown
  wallet, or all on All wallets), Balance in the summary card, Move in quick entry, moves in the table.

**CHANGED**
- Moves are not spending or income unless Count moves is on.
- Backups are `schemaVersion` 5 (wallets, moves, each transaction's wallet); older backups restore into the main
  wallet. A 0.7.0 backup can't be restored by 0.6.x.

**UNDER THE HOOD**
- Migration `20261129000000_wallets.sql`: `wallets`, `moves` (RLS, same-account foreign keys),
  `transactions.wallet_id` backfilled to a main wallet, a trigger so older apps still save, `ensure_main_wallet`,
  `wallet_balances`, `search_wallet_transactions`, `replace_all_data` with wallets and moves (the old signature
  forwards to it). **Apply it to the Supabase project (after a backup) before using 0.7.0.**
- `walletsRepository`, `useWallets`, `WalletSheet`, `WalletSwitcher`, `MoveRow`; `withMoves`, `moveTotals`,
  `withMovesByDay` in `summary.ts`.
- Tests: 199 (schema on PGlite, wallet rules, backup v5).

---

## 0.6.7 — 2026-11-29

**CHANGED**
- Dark is the default theme (it was Cherry Blossom), for a first start; a theme already chosen stays. The splash,
  the loading screen and the web app's colours follow it (`#1A1B26`), and the iPhone Home Screen status bar is
  black.

---

## 0.6.6 — 2026-11-29

Bug sweep (two code reviews) and Expo 58.1. PATCH.

**FIXED**
- Signing out by itself (session revoked or expired) now forgets this device's account data too — the "Undo
  restore" copy, device markers, a pending toast and dialog — so the next account never sees the previous one's.
- An Undo that fails says so, and screens re-read (it failed silently).
- Sign-in says why it was refused: account not confirmed, too many tries, or email and password don't match.
- Switching month (or kind, or search text) while offline no longer leaves the old figures under the new name.
- Search, the editor, a category, the bell's list and deleting a category say "Can't reach your data" (or that
  the item is gone) instead of failing silently or showing a blank / "empty" screen; the bell isn't marked seen
  when its list couldn't be read.
- A restore whose answer was lost keeps its safety copy; only refused rows read "backup damaged".
- Bell messages (recap, What's new, year recap) are retried after an offline launch instead of lost.
- The number pad's 000 near the digit limit changes nothing (it multiplied by 100 or 10).
- Wide quick entry: today stays today after midnight; screen-reader labels include "+" for income and Left.

**UNDER THE HOOD**
- Expo 58.1.0 and patch updates (expo-dev-client, expo-file-system, expo-router, expo-sharing,
  expo-splash-screen); `expo-doctor` 20/20.
- `unlessGone`, `signInError`, `useDbQuery` tracks which query its data belongs to; README: keep "Max rows" ≥ 1000.
- Tests: 177.

---

## 0.6.5 — 2026-11-29

**CHANGED**
- The app icon: "the last day on the calendar" in the Pitch Black palette (owner's choice from five directions),
  replacing Expo's template icon on Android (adaptive, with a monochrome themed icon), the web app (rounded,
  maskable, Apple touch icon, favicon) and the splash image. SVG masters and sizes in `assets/brand/`.
- The splash tagline follows the app's language: "Welcome to Tanggal Tua" in English, "Selamat Datang di Tanggal
  Tua" in Indonesian ("Tanggal Tua" is never translated). It was Indonesian in both before.

**UNDER THE HOOD**
- `android.adaptiveIcon.backgroundColor` is `#1F1F1F`. Expo 58.1 still waits for a phone-tested release.

---

## 0.6.4 — 2026-11-27

**FIXED**
- Web app on phones: the Home | Charts labels were cut off at the bottom (0.6.3 did not fix it). Each tab's label got
  a 10 px box for 11 px text, which the web clips; the web's bottom bar is now 56 px plus the safe area. The phone
  app is unchanged.

---

## 0.6.3 — 2026-11-27

**FIXED**
- Web app in Safari on the iPhone: the Home | Charts tabs were cut off under the browser's toolbar. The page now
  takes the visible height (`100dvh`, `100%` where unsupported).

---

## 0.6.2 — 2026-11-27

Layout E reworked after the owner's first look at the live web app. Polish and fixes — PATCH.

**CHANGED**
- Wide Home: a summary card with Spent and Income large, then Left, Daily average and Transactions (replaces the
  totals line); a roomier quick-entry card (Expense | Income by the title, 56 px fields, a large amount in the kind's
  colour, the chosen category's badge in its list, a **New** button, the row wrapping in two whole groups).
- Sheets (period, day, theme, language…) are a centred dialog on wide windows.
- The category list uses TangTu's chevron instead of the browser's arrow.

**FIXED**
- A new account with no categories: the quick entry says how to add one straight away, not only after Save.
- Web dev server: "Cannot manually set color scheme" (NativeWind `darkMode: 'class'`).
- `unstable_settings.initialRouteName` (deprecated in SDK 58) → `anchor`.

**UNDER THE HOOD**
- `TextField` takes `inputStyle`. Expo 58.1 still waits for a phone-tested release.

---

## 0.6.1 — 2026-11-27

**FIXED**
- Web app on Vercel: opening or reloading any address other than `/` (for example `/settings`) showed Vercel's
  404. `vercel.json` rewrote to `/index.html`, which `cleanUrls` redirects; it now rewrites to `/`.

---

## 0.6.0 — 2026-11-26

The web app: TangTu runs in a browser and installs on an iPhone's Home Screen; wide windows get the ledger
layout E, "Buku kas" (docs/SPEC.md §4, §13.9). A new capability — MINOR (§10.2). No migration; backups unchanged.

**Self-hosters: the web app is optional. To have it, follow README step 6 (Vercel, two environment variables).**

**NEW**
- Web app (react-native-web, single-page export) with a manifest, iPhone Home Screen tags, icons and a small
  service worker that keeps only the app's own files; `vercel.json` for the deploy.
- Layout E on windows 960 px and wider: filters always on the left, the totals in one line, a quick-entry row by
  keyboard (Tab between fields, Enter saves and returns to the amount), the transactions as a table by day with
  Again · Edit · Delete on each row; the tabs as a rail; other screens in a centred column.
- Backup in the browser: shared or downloaded; restore through the browser's file chooser; the safety copy for
  Undo restore in IndexedDB.

**CHANGED**
- Dialogs go through `showAlert`: the system dialog on the phone as before, TangTu's own in the web app.
- A screen opened straight from an address has Home under it, so Back is always there.
- The toast is at most 560 px wide (only noticeable on wide windows).

**UNDER THE HOOD**
- Platform twins (`.web.ts(x)`): `src/platform/kvStorage`, `installLocalStorage`, `backupFiles`;
  `db/legacyRepository`; `components/wide/WideHome`. The web bundle has no expo-sqlite (checked on the export).
- `useTransactionSearch(…, { panel: true })` and `reset()`; `useTransactionActions` returns `again`, `edit`,
  `confirmDelete`; `useSearchRangeLabel` shared by both search layouts; `useWideLayout` / `useWideGutter`.
- ESLint refuses `Alert` from `react-native`. Tests: 172 (`platform-files.test.ts` new; the literal-text check
  also reads `showAlert`).

---

## 0.5.0 — 2026-11-26

TangTu goes online: the data lives in each user's own Supabase project (docs/SPEC.md §0.4, §14.9–16). A change of
purpose — MAJOR by the rules, MINOR under `0.x` (§10.2). Old backups still restore.

**Self-hosters: before installing, create a Supabase project and run `npx supabase init`, `link` and `db push`
(README).**

**NEW**
- Sign in with an account made in your project's dashboard (no sign-up, no password reset in the app). You
  stay signed in until you sign out, and the sign-in screen remembers the last email (never the password).
- Settings → Account: "Signed in as …" and Sign out (asks first; this device's markers and the restore safety
  copy are cleared, so the next account never gets the previous one's Undo restore).
- The offline version's data on an Android phone is offered to the account once (Home card, and Settings → Your
  data until it's moved). The old database is only read, never changed.
- "Can't reach your data" with Try again on Home, Charts, a category and a day, instead of a red error; the last
  data stays on screen.
- A build without Supabase settings opens "TangTu isn't set up yet" instead of crashing.

**CHANGED**
- All data (categories, transactions, the bell) lives in Supabase Postgres with row level security; the phone
  keeps only preferences, device markers and the session.
- Ids are UUIDs made by the database instead of whole numbers counting up.
- Backup and restore work on the signed-in account. The file is the same `format: 1` with `schemaVersion` 4
  (UUID ids; the offline version refuses it as newer). A restore gives rows new ids, all or nothing, and only
  touches this account; every older backup still restores. The safety copy for Undo restore is still on the
  device.
- Android auto-backup is off (`allowBackup: false`): the session must not land in a Google Drive backup (S1).
- Dev tools: mock data is sent as one restore; "Nuke" empties the signed-in account (test accounts only).

**FIXED**
- The new-transaction form no longer says "No categories yet" while the categories are still loading (it was
  most visible right after signing in).

**REMOVED**
- The on-phone SQLite tables and their migrations (`src/db/database.ts`). The old file is kept, read only.

**UNDER THE HOOD**
- `supabase/migrations/20261126000000_init.sql`: tables with UUID ids and `user_id`, a composite foreign key so a
  transaction's category is the same account's and kind, RLS policies, and the functions `categories_by_use`,
  `search_transactions`, `used_categories`, `replace_all_data`.
- `@supabase/supabase-js` + `react-native-url-polyfill`; the session in `expo-sqlite/localStorage`; tokens
  refresh only in the foreground. `src/db/db.ts` (errors to `connection` / `auth.signedOut`, paging past
  Supabase's 1000-row cap), `src/db/supabase.ts`, `src/auth/AuthProvider.tsx`, `Stack.Protected` in the root
  layout.
- Git ignores everything in `supabase/` but the migrations (the CLI's `config.toml` and linked project).
- Tests: 161. The migrations run on PGlite (Postgres in WebAssembly, dev dependency) with Supabase's auth stubbed:
  RLS between two accounts, constraints, restore. Logic tests use in-memory rows. `npm run test:live` checks the
  repositories against the project on two test accounts (needs `.env.test.local`; refuses an email without
  "test" in it unless it is listed in `TANGTU_LIVE_ALLOW_EMAILS`, since it empties both accounts).

---

## 0.4.2 — 2026-11-23

The add / edit screen and navigation (docs/AUDIT-0.4.0.md, release 2).

**FIXED**
- Tapping twice quickly no longer opens the same screen twice (reported on the phone: "+ New" opened two
  category editors that both had to be closed). Applies to every screen.
- Opening the number pad closes the keyboard, so the amount stays in sight while you type it.
- "Enter the amount first" no longer comes back by itself after the amount is filled and then emptied.
- Two quick taps on the number pad both count.
- Deleting a transaction no longer shows an empty screen while it closes.
- Switching Expense | Income no longer shows the other kind's categories for a moment.

**UNDER THE HOOD**
- Root-stack screens use Expo Router's `dangerouslySingular`; `__tests__/navigation.test.ts` checks every
  route is declared in `src/app/_layout.tsx` and singular.
- Tests: 169.

---

## 0.4.1 — 2026-11-23

Fixes from the 0.4.0 audit that tests can prove (docs/AUDIT-0.4.0.md, release 1).

**FIXED**
- Changing the month's start day no longer skips a month recap: the next recap comes at the next boundary
  under the new start day. The same fix keeps "tanggal tua" from being held back after such a change.
- The year recap can no longer appear twice (with a start day from about 19 up, the bell's 60-day trim used
  to let it through again).
- The bell's month recap says "Rp X more than your income" when spending passes income, as Home does, instead
  of "left -Rp X".
- Restore refuses a backup file with a transaction whose amount isn't a whole positive number or whose date
  isn't valid (such a file was accepted and its rows showed up with no date).
- Error messages are always in the app's language; no technical text.

**UNDER THE HOOD**
- Temporary copies of the data are cleaned from the cache: the picked restore file once read, older export
  files at the next export.
- `src/utils/bellSchedule.ts` (`recapHandledThrough`, `recapDedupeKey`, `yearToRecap`); device marker
  `lastYearRecap`; dedupe keys of recaps and "tanggal tua" carry the start day.
- `.prettierrc` with the project's style.
- The owner's other working notes (`docs/HANDOFF.md`, `docs/AUDIT-*.md`) are git-ignored like
  `docs/IMPROVEMENT_PLAN.md`; `docs/SPEC.md` stays in the repo.
- Tests: 167 (backup row checks incl. a year of mock data, recap scheduling, recap wording, error messages).

---

## 0.4.0 — 2026-11-23

Three new themes.

**NEW**
- Themes **Matcha** (matcha-latte canvas, matcha-powder buttons; spending in deep matcha ink, income teal-green), **Iced Latte** / Kopi Susu (warm cream and coffee) and **Pitch Black** /
  Hitam Pekat (true black for OLED screens, soft grey text, calm gold). Settings → Theme now lists six: Light,
  Dark, Cherry Blossom, Pitch Black, Matcha, Iced Latte.

**CHANGED**
- Light: spending is shown in the theme's blue (it was the same green as income, so the two looked alike on
  Home). Income stays green, and the Light swatch in Settings now matches the screen.

**UNDER THE HOOD**
- `ThemeName` gains `matcha`, `latte`, `black`; the contrast test covers them with no accepted exceptions
  (15 more checks). The light tints serve Matcha and Iced Latte, the dark tints Pitch Black.
- docs/SPEC.md §6.1: both theme tables; "Dark is navy; Pitch Black is the one true-black theme".

---

## 0.3.0 — 2026-11-22

Home shows income next to spending, search lives on Home, and the bell has more to say.

**CHANGED**
- Home's summary card: Spent and Income side by side at the same size; "left" is a small line under them,
  shown only once the period has income, and calm text (not red) when spending passes income.
- Search moved onto Home: a field between the card and the list. Touching it swaps the card for a one-line
  count, shows date chips (This month · Last month · 3 months · All time · Pick dates…) and category chips,
  and the list filters live. Cancel or Back ends it.
- The period recap in the bell adds the biggest purchase and which top categories were higher or lower than
  usual; with no income it shows the spending alone.

**NEW**
- Bell: "Tanggal tua is here", once per period in its last 7 days, with what's left and about how much per
  day (only with income and something left).
- Bell: "Your 2026 in TangTu", the year recap, early in the new year.

**REMOVED**
- The separate search screen and the magnifier in Home's header (search is on Home now).

**UNDER THE HOOD**
- `searchTransactions` takes an optional date `range`; `searchRange` (pure) builds the chips' ranges;
  `useTransactionSearch` + `SearchPanel`.
- Activity kinds `tanggal_tua`, `year_recap`; `recap` params gain optional `biggest` and `compare`;
  `buildTanggalTua`, `buildYearRecap`, `hasActivity`. Not backed up, so no backup change.
- Tests: tanggal tua window, start day and no-bad-news rule; biggest purchase and "usual"; old recap rows;
  year recap with start days 1 and 25; search date chips and ranges (143 tests).

---

## 0.2.0 — 2026-11-22

The add screen, redesigned, and rupiah only.

**CHANGED**
- Add / edit transaction redesigned (docs/SPEC.md §4): Expense | Income first, then the amount big and
  centred with a "Tap to enter the amount" hint, then the categories, then the day chip and the note on one
  line, Save pinned at the bottom.
- The number pad is closed when the screen opens. Tapping the amount slides it up from the bottom (blinking
  caret) while Save stays in place; it slides away on ⌄, Back, picking a category, or touching the day or the note.
- Quick-amount chips show the number only ("10.000", "100.000"), all at the same size.
- The day is one chip ("Today ▾") that opens Today · Yesterday · Pick a date….
- Save is always enabled and always says "Save". Pressed with something missing it shows where: no amount →
  the pad opens, the amount shakes, "Enter the amount first"; no category → the grid scrolls into view and
  shakes, "Pick one to save". Calm colour, warning haptic, announced to screen readers.

**REMOVED**
- Other currencies (owner, §14.1): no currency choice on the add/edit screen, no default currency in Settings.
  Every new transaction is rupiah and every total counts rupiah. Transactions already logged in another
  currency keep their currency and stay "not in totals"; 0.1.x backups still restore (their default
  currency is ignored).

**UNDER THE HOOD**
- `defaultCurrency` removed from the store and from backups; screens use `DEFAULT_CURRENCY`.
- Mock data is rupiah only. `NumberPad` gained `onHide`; `ChoiceSheet`'s hint is optional; `formatQuickAmount`;
  `FormField` gained `message`; `hapticNudge`.
- The pad animates its holder's height (Reanimated `withTiming`), not a layout animation, so Save never moves.
- Tests: an old backup's `defaultCurrency` is ignored; mock data has no other currencies.

---

## 0.1.1 — 2026-11-22

Fixes from the first run on the owner's phone.

**FIXED**
- Add / edit transaction: the keyboard no longer covers the note field. The form now scrolls the field above
  the keyboard and the Save bar (`KeyboardAwareScrollView` with a `bottomOffset` that clears the bar).

**CHANGED**
- Settings → Language: "Follow phone" / "Ikuti HP" is now **"System default" / "Default sistem"**.

**UNDER THE HOOD**
- Release rules (AGENTS.md, docs/SPEC.md §10.3): commits and PRs carry no `Co-Authored-By` or other
  attribution lines; §10.3 notes which parts the owner asked for and which Claude wrote.
- `docs/IMPROVEMENT_PLAN.md` (the owner's working notes) is git-ignored, as in TracKar.

---

## 0.1.0 — 2026-11-22

Phases 1–6 of the build order (docs/SPEC.md §13): setup, design system, categories, core loop, charts, safety, polish.

**NEW**
- Project created on Expo SDK 58 (Expo Router, TypeScript strict, New Architecture), identity per §0.1.
- TracKar's design system: the three themes (Cherry Blossom, Light, Dark), Nunito type scale, components
  (Touchable, AppText, Card, Button, BottomSheet, ToastHost, SegmentedControl, MonthSwitcher, pickers, swipe
  actions, sortable list, the eye), copied from TracKar and adapted.
- Category tints (8, per theme) in the theme for the category badges.
- English | Bahasa Indonesia from the first screen: own typed dictionaries (`src/i18n`), `useT()` with
  interpolation and English plurals, "Follow phone" via `expo-localization`, own month/weekday tables.
- Periods with a user start day (default 1; 29–31 clamp to short months), keyed by the month they end in.
- Themed splash: TangTu · Tanggal Tua · "Selamat datang di tanggal tua".
- Home and Charts tabs with the shared period header (tap the period to pick another) and empty states.
- Settings: Theme and Language.
- Dev gear (dev builds only): Nuke database.
- Categories (phase 2): Settings → Categories, Expense | Income, drag to reorder, add / edit / archive /
  restore / delete with Undo. New categories start from a template (§7.3: name, icon and colour filled in)
  or blank; icon picker with the §7.2 groups and search in both languages; 8 preset colours; live badge
  preview. Nothing is created automatically.
- Transactions (phase 3): add / edit / delete with Undo on an in-app number pad with quick amounts;
  Expense | Income; category grid with the most used of the last 60 days first and "+ New"; Today ·
  Yesterday · Pick a date; optional note. Home: summary card (spent, income · left, top category, daily
  average, count; hidden until the eye), transactions grouped by day with day totals, swipe for Again ·
  Edit · Delete, long-press for the same, pull to refresh, + button that hides while scrolling.
- Currencies: IDR, USD, JPY, EUR, SGD, each in its usual format. Default currency in Settings (with a
  warning, nothing converted); each transaction can use another. Totals count the default currency;
  others are listed under the summary as "not in totals".
- Charts (phase 4), for the shared period: **where it went** (categories ranked by spending with bar,
  amount and share; top 7 + "Other" to unfold; tap to open the category), **the trend** (spent over the
  last 6 periods from the first one with data; tap a bar to switch period; a hint until there are two),
  **spent per day** (a bar per day, today outlined, dashed daily-average line; tap a day to open it).
  Other currencies are named as not counted.
- Category screen: its total and share for the period, its trend, its transactions by day; period
  arrows; edit button. Day screen: what was spent and earned that day, and its transactions.
- Home's three summary stats are buttons: top category → its screen, daily average → Charts,
  transactions → scrolls to the list.
- Backup and restore (phase 5): Settings → Your data → **Export backup** (JSON through the share sheet,
  then "Did you save the backup?"; only "Yes, saved" updates **Last backup**), **Restore from backup**
  (validated, confirmed, replaces everything, applies only valid preferences) and **Undo last restore**
  for 7 days from a safety copy taken just before the restore.
- Polish (phase 6): **search** by note or category name with category chips; **Month starts on** (start
  day 1–31) in Settings; **the bell** with month recaps (spent, income, left, top 3), "Backup restored" and
  "Restore undone", written in the current language; **What's new** page (Settings → About, and the bell
  on the first launch of a new version) with notes in English and Indonesian.
- Dev gear (dev builds only): **Mock data · 6 months / 1 year** — deterministic fake history with big and
  quiet months, salary on the start day, and a few yen / dollar transactions.

**FIXED**
- Settings showed garbled characters ("Â·") in the footer and the currency list: `settings.tsx` had been
  saved with a double UTF-8 encoding.

**UNDER THE HOOD**
- Tests in `__tests__/` (plain Node + type stripping, `npm test`): period maths for every start day incl.
  Dec → Jan and February, contrast of every theme token and tint, dictionaries complete and consistent in
  both languages, date tables, relative dates, preference validation, and no hard-coded UI text.
- Migration v1: `Categories`. Repository tests run against real SQLite (`node:sqlite`): names in both
  languages and uniqueness, archive/restore, delete + Undo restoring the same row, reorder, next tint, and
  every catalog icon existing in Ionicons.
- Migration v2: `Transactions` (amount in the currency's smallest unit, own `currency` column). Tests for
  transactions, Undo, archived categories in history, most-used order, `summarize` (one totals function,
  currencies kept apart, period start days), day grouping, money formats and the number pad.
- `DomainError` now carries a code + params (translated by the screen), not an English sentence.
- React Native 0.88 ref types: `HostInstance` / `TextInputInstance` replace `View` / `TextInput` as ref types
  in the copied components.
- Lockfile generated with npm 10.9.8.
- Chart data is pure and tested (`rankCategories`, `trendKeys` / `trendPoints`, `spendByDay` in
  `src/utils/summary.ts`): every figure goes through `summarize`, so the trend and the daily bars add up
  to Home's numbers for any start day. `listTransactions` takes an optional category; `firstTransactionAt`.
- Transaction rows and their swipe / long-press actions moved out of Home into `TransactionRow` and
  `useTransactionActions`, shared by Home, the category and the day screens.
- Backup format and SQL in `src/db/backupRepository.ts` (testable), files / share sheet / safety copy in
  `src/services/backup.ts`. Tests: round trip (ids, currencies, archived categories, totals), every
  rejection (not a TangTu file, newer version, damaged, empty), atomic restore (a bad row changes
  nothing), columns mapped by name, mock data deterministic and never in the future.
- Migration v3: `Activity` (kind + JSON params, never sentences). Cleared on restore, never backed up.
  Tests: migrations from every older schema, bell dedupe / unread / trimming, recaps from `summarize`, every
  bell message in both languages with no unfilled placeholders, release notes (version = app version, order,
  both languages alike), search (wildcards, names in both languages, chips).
- SDK 58: `File.write()` is now async (it was sync in TracKar's SDK 57) and is awaited.
