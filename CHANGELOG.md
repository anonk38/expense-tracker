# Changelog

All releases of **Expense Tracker Web**. Each release is numbered *Version 1, Version 2, Version 3 ...*
(the same number appears in the zip file name, in `frontend/src/version.ts`, in `app.py` and inside the app on the
login screen, in the sidebar and at the bottom of Settings).

| Release | Headline |
|---|---|
| **Version 14** | Phone and tablet layout fixes found by a real-browser audit, "check Spam" hint, admin **Send test e-mail** card, Brevo setup guide, mail test fix |
| **Version 12** | **Admin panel** (users, online/active, platform, location, suspend / reset / delete, registration switch, DB backup), phone & Windows-app **scroll fixes** (no cropping, every tab opens at the top, faster tab switching) |
| **Version 11** | Forgot password by **e-mail code** (free via Gmail or Brevo), sign in with e-mail, **wallet card designs**, dark-mode dropdown fix, professional buttons |
| **Version 10** | "Forgot password?" with one-time recovery codes (free, no email), username remembered on the device, owner reset tool |
| **Version 9** | Link preview: shows the Expense Tracker card (name + picture) when the site address is shared in WhatsApp, Messenger or Facebook |
| **Version 8** | Security hardening from the 18-point audit: strict headers + CSP, rate limits, safer login/sessions, validated imports, no eval, removed unused library |
| **Version 7** | Phone layout fixes in the Log Transaction form (date / tags overlap, cut-off category names) |
| **Version 6** | Charge box now appears for every bKash / Nagad / Rocket / Upay wallet, and charges can be added to transactions you already logged |
| **Version 5** | Automatic mobile banking charges (Send Money, Cash Out, NPSB) for bKash, Nagad, Rocket, Upay, editable rates |
| **Version 4** | Edit / delete transactions from every screen (Home, History, wallet details), editable transfers, delete inside the edit form |
| **Version 3** | Edit and reorder wallets, mobile banking (bKash, Nagad, Rocket, Upay), DPS, rearrangeable wallet sections |
| **Version 2** | Edit and delete transactions (buttons visible on phones too) |
| **Version 1** | First web release: Flask + SQLite backend, login, cross-device sync, installable phone app |
| *Before* | Open-source desktop/Android app (single device, no login, data only in the browser) |

---

## Version 14

Built on top of the current site (new logo, favicon, robots.txt, README credits and the new e-mail design are all kept unchanged).

### Added
- **Admin panel: E-mail delivery card.** Shows whether Brevo or Gmail is used and the sender address (never a key), and has a
  **Send test e-mail** button that sends a test in the same design as the real code mails. When it fails it explains why
  (wrong key, sender not verified in Brevo, bad Gmail App Password). Endpoint `POST /api/admin/test-email`: admin only (others get 404),
  CSRF header required, rate limited to 5 per 10 minutes.
- **Spam hint** after a code is sent (sign-up e-mail verification and Forgot password by e-mail): "No e-mail yet? Check your Spam / Junk
  folder and tap Not spam", also in Bengali.
- **Mail headers:** `Date`, `Message-ID` and `Auto-Submitted` on SMTP mail, optional `MAIL_REPLY_TO` (SMTP and Brevo). Brevo and Gmail
  errors are turned into short, secret-free explanations for the admin test button.
- **Guide `docs/EMAIL_SETUP.md`** (Gmail quick start; Brevo with your own domain: API key, SPF / DKIM / DMARC, sender, test).
  The permanent fix for Spam is a Brevo-authenticated domain. A `@gmail.com` address as sender through Brevo is weak because the mail
  does not come from Google's servers.
- `tests/phone_audit.cjs`: repeatable browser audit for phone / tablet layout.

### Fixed: phone and tablet layout (found by testing the real built site at five device sizes)
- **Settings (phones):** the PIN box pushed "Enable Security Lock" about 24 px off the screen, so the page scrolled sideways.
- **Tablets in portrait (about 768 px):** the side menu appeared from 768 px and squeezed the page into 512 px, so Wallets buttons were cut
  off and History needed sideways scrolling. The bottom bar now stays until 1024 px; the side menu appears on iPad landscape and laptops.
- **History filters** wrap onto several lines instead of running off the screen.
- **Small buttons:** icon buttons were 24 to 28 px. On touch screens every button now has an invisible 6 px extra tap area, with no change
  to the layout.
- **iPad zoom:** text boxes use 16 px on every touch screen (before: phones only), so Safari does not zoom in when you tap one.
- **Tests:** `tests/test_email_reset.py` expected the old 3-argument mail function and the old subjects; it now matches the new e-mail
  design. New `tests/test_mail_v14.py` covers Brevo / SMTP payloads, headers, failure hints and the admin test button.

### Before → After
| Area | Before (Version 12 + new logo) | After (Version 14) |
|---|---|---|
| Checking the mail setup | Only by trying "Forgot password" | Admin test button with plain explanations |
| After sending a code | Small hint or none | Clear Spam hint box (English and Bengali) |
| Settings on phones | Sideways scroll | Fits the screen |
| Tablets in portrait | Cramped side menu, cut-off buttons | Bottom bar, full-width pages |
| History filters | Ran off the screen on tablets | Wrap onto several lines |
| Tap targets on touch screens | 24 to 28 px | +6 px invisible area on each side |
| `test_email_reset.py` | Failed (old mail function and subjects) | Passes |

### Tested and not tested
- **Tested:** all three backend test files; the real built site (with the new logo) in headless Chromium at iPhone SE, iPhone 14, Android 360 px,
  iPad portrait and iPad landscape with the new CSS added to it; the new screens (Spam hint, admin e-mail card) in a browser; syntax check of all
  frontend files.
- **Not tested here:** the final `npm run build` (the GitHub Action does it, so check its log), real e-mail delivery, real Android / iPhone / iPad
  devices, the Facebook / Messenger preview problem (403 in the Sharing Debugger), which this release does not change.

### Notes for upgrading
- No database change and no new setting. Push, wait for the Action, then `git pull` and **Reload**.
- Keep Brevo key and Gmail App Password **only** in the PythonAnywhere WSGI file. Never paste that file anywhere.

---

## Version 12

### Added: Admin panel
- The **first account ever registered** becomes the administrator automatically. On an existing site the **oldest account** becomes admin when the site updates (the database migrates itself, nothing is lost). Only the admin sees **Admin Panel** (sidebar, or *More* on phones).
- Dashboard: Total Users, Active Today (last 24 h), Online Now (last 15 min), Platform split (Android / Windows / iOS / Browser).
- Users list (table on desktop, cards on phones) with search, status and platform filters: username, status badge (Online / Active / Inactive / Suspended), platform, location (city, country) + IP, joined date, last active.
- Actions: **Reset password** (typed or auto-generated temporary password, shown once, user signed out everywhere), **Suspend / Activate** (blocked users see "This account has been suspended. Please contact the administrator."), **Delete** (type the username to confirm). The admin cannot suspend, reset or delete their own account.
- **Allow new registrations** switch and **Download DB backup** (consistent SQLite copy).
- Privacy: the admin API returns account information only. It never returns anybody's wallets or transactions.
- Device label stored per sign-in: `Android App`, `Windows App`, `iPhone / iOS`, `Desktop Browser`. The Windows app announces itself with an `X-App-Client` header (its browser engine looks like Edge).
- Location is looked up **in the admin's browser** from the stored IP via `ipwho.is` (the free PythonAnywhere server cannot call out). The CSP now allows that one address. If it is blocked, the panel just shows the IP.

### Fixed: phone / Windows app layout and speed
- Content is no longer cropped at the top or bottom (`100dvh`, safe-area insets, extra bottom padding).
- One clean scroll area (`overscroll-behavior: contain`), no nested scroll traps.
- **Every tab opens at the top.** Tapping the tab you are already on scrolls smoothly to the top.
- Faster tab switching: derived numbers and lists are cached (`useMemo`), wallet cards are memoised, backdrop blur is lighter on phones.

### Changed: new logo
- New logo (flat white wallet on green) for the website, installed app, Android / Windows apps and link previews. Features are unchanged.
- `play-store/` holds the Google Play files: 512x512 store icon, 1024x500 feature graphic, adaptive icon layers (foreground, background, monochrome).
- The Android `.apk` and Windows `.msi` keep their old icon until you rebuild them with the new `assets/icon.png`.

### Upgrade notes
1. Push to GitHub, let the Action rebuild `static_dist/`, then `git pull` on PythonAnywhere and press **Reload**.
2. Nothing else to configure. Existing accounts keep working.
3. Stored IPs and device names are personal data: tell your users (see SECURITY.md).

---

## Version 11

### New
- **Forgot password by e-mail.** Sign in page > *Forgot password?* > enter username or e-mail > a **6-digit code** arrives by e-mail
  (valid 15 minutes, works once) > choose a new password. Recovery codes still work (*Use a saved recovery code instead*).
- **Recovery e-mail** in Settings > Account & Sync (and an optional field when creating an account). The address must be confirmed
  with a code first. You can also **sign in with the confirmed e-mail** instead of the username.
- **Free sending, your choice:** your own Gmail (App password, works on free PythonAnywhere) or Brevo (HTTPS API, free 300 mails/day).
  Settings go into the WSGI file (see `wsgi_pythonanywhere.py` and README). Without them the app behaves exactly like Version 10.
- **Wallet card designs.** 20 designs (Midnight Black, Platinum, Royal Gold, Crimson, Sapphire, Ocean Teal, Emerald, Violet Night,
  Sunset, Rose Quartz, Graphite, Forest; mobile wallet looks Magenta Wave, Flame Orange, Royal Purple, Leaf Green, Sky Blue; Banknote,
  Vault, Clean White) with patterns, a chip and a glossy finish. Pick one when creating or editing a wallet, with a live preview.
  Typing *bKash / Nagad / Rocket / Upay* suggests the matching mobile look. Optional **card tag** (last 4 digits) tells similar cards apart.
  The designs are drawn with gradients and vector patterns; they are not official bank or brand artwork and contain no logos.
- **Professional buttons:** one consistent button system (primary, secondary, danger, ghost, three sizes, focus ring, pressed and
  disabled states). Older buttons got the same polish automatically.

### Fixed
- **Dark theme: dropdowns turned white.** The open list of every dropdown, the date/time pickers and browser autofill now follow
  the app's theme. Tailwind's `dark:` styles now follow the app's own light/dark switch instead of the phone's setting.

### Security notes for this release
- E-mailed codes are random 6-digit numbers stored only as a keyed hash, valid 15 minutes, single use, destroyed after 5 wrong
  guesses, and limited per IP and per account (plus a 60-second resend gap). Unknown and known accounts get the same answer.
- A successful reset signs out every device and sends a "your password was changed" notice to the e-mail.
- Adding or changing the e-mail needs the current password and a code sent to the new address.
- The API key / app password live only in the WSGI environment, never in the repository or the database.

### Notes for upgrading
- The database upgrades itself (new `email` column and `email_codes` table). Existing wallets keep their colour as a *Classic* design.
- Add your e-mail in Settings after setting up Gmail/Brevo; until then Forgot password uses recovery codes as before.

---

## Version 10

### New
- **"Forgot password?" on the sign-in page.** Enter your username, one **recovery code** and a new password. **Your data is never
  touched; only the password changes.** It is free: no email service, no SMS and no extra account are needed.
- **Recovery codes.** When an account is created, the app shows **8 one-time codes** (like `AB2CD-EF3GH`) with *Copy all* and
  *Download* buttons. The account can only be used after you confirm that you saved them. Each code works once.
- **Recovery codes in Settings** (Account & Sync): see how many are left and create a fresh set (asks for your current
  password; the older codes stop working). Existing accounts, such as yours, create their first set there.
- **Username is remembered** on the device (the password never is), so a forgotten username is pre-filled on the sign-in page.
- **Owner tool `reset_password.py`** for the person who runs the website: `python reset_password.py --list` shows all usernames,
  `python reset_password.py USERNAME` sets a new password without deleting any data. It is the last resort if both the password
  and all recovery codes are lost.

### Security notes for this release
- Codes are random (10 characters, about 50 bits), stored only as a keyed hash (HMAC-SHA256 with the server secret), shown once,
  single use, and never logged.
- Wrong guesses get the same answer for an unknown user and a wrong code (no account hunting), are limited to 10 per hour per
  IP and 8 per 10 minutes per username, and a lock blocks even a correct code until it expires.
- A successful reset signs out every device. Choosing a weak password does not use up the code.
- Sessions, CSRF checks, rate limits and all Version 8 protections apply to the new endpoints.
- Keep `SECRET_KEY` (or `instance/secret_key`) unchanged: if it changes, old recovery codes stop working.

### Before → After
| Area | Before (Version 9) | After (Version 10) |
|---|---|---|
| Forgot the password | Only the website owner could fix it by editing the database by hand | "Forgot password?" with a recovery code, or `reset_password.py` for the owner |
| Forgot the username | No help | Pre-filled on the device; `reset_password.py --list` for the owner |
| New account | Straight into the app | Recovery codes are shown and must be saved first |

### Notes for upgrading
- No data change; the database gets one new table automatically.
- **Existing accounts have no recovery codes yet.** Sign in, open Settings > Account & Sync > *Recovery codes*, type your password and
  press *Create codes*. Save them before you need them.

---

## Version 9

### New
- **Link preview.** When you send the site address in WhatsApp, Messenger, Facebook, Telegram and similar apps, a card with the
  app name, a short description and a 1200 x 630 picture (logo on the red background) appears under the link. It uses the
  standard *Open Graph* and *Twitter Card* tags in `index.html`.
- The server fills in the site's own address (`https://yourname.pythonanywhere.com`) automatically, so the tags work on any domain.
  You can also fix the address with the optional `SITE_URL` setting.
- **Kept private on purpose:** the page tells search engines not to list it (`noindex`, `robots.txt`). The preview shows only the
  app name, description and picture, never any of your data, which stays behind the login.

### Security notes for this release
- The injected address is validated and HTML-escaped (a fake `Host` header cannot add code to the page) and is always `https://`
  in production.
- No new endpoints and no new data collected; all Version 8 protections are unchanged and were re-tested.

### Before → After
| Area | Before (Version 8) | After (Version 9) |
|---|---|---|
| Sharing the site link in chat apps | Plain link, no picture | Card with picture, name and description |
| Search engines | Could list the login page | Told not to (`noindex`, `robots.txt`) |

### Notes for upgrading
- No database change and no new login. Chat apps remember old previews for a while: to refresh, share the link again after a
  few minutes, or use Facebook's "Sharing Debugger" (it has a *Scrape again* button).

---

## Version 8

Full security audit against the 18-point checklist (see [SECURITY.md](SECURITY.md)). No feature was removed.

### Security fixes
- **No more `new Function()` in the amount field.** The maths in the amount box is now evaluated by a small safe parser, so typed
  text can never run as code. (Side effect: odd inputs such as `2)//1`, which the old code accepted by accident, are now rejected.)
- **Strict security headers:** Content-Security-Policy, HSTS, X-Frame-Options, Permissions-Policy, Cross-Origin policies.
- **Login hardening:** equal timing for unknown users and wrong passwords, per-IP and per-username limits, common/short/long
  passwords refused, sessions of other devices end when the password is changed, `__Host-` Secure session cookie.
- **CSRF / CORS:** write requests must now also come from the same origin (`Origin` header checked).
- **Rate limits** on the API, sign-up, saving and password change.
- **Validated input:** ledger structure and size limits on the server; backup files are size-limited and every record is
  cleaned before import. Importing a backup no longer overwrites this device's PIN lock, theme or privacy setting.
- **CSV export** neutralises spreadsheet formulas (`=`, `+`, `-`, `@`) and now opens Bengali text correctly in Excel.
- **Errors never leak details:** unexpected errors are logged on the server and shown as "Server error". Debug mode is forced off.
- **Files and database:** dot-files are never served, database file mode 600, folder mode 700, foreign keys on, automatic
  upgrade of older databases.
- **Clean-up and updates:** removed the `xlsx` library (known vulnerabilities, only used to write CSV) and the leftover desktop
  code; added Dependabot for weekly dependency updates; added `SECURITY.md`.

### Before → After
| Area | Before (Version 7) | After (Version 8) |
|---|---|---|
| Amount field | Ran typed text through `new Function()` | Safe parser, no code execution |
| Browser protection | Basic headers | + Content-Security-Policy, HSTS, Permissions-Policy, COOP/CORP |
| Login | Per-username lock | + per-IP limit, equal timing, weak-password check, other devices signed out on password change |
| Cross-site requests | Custom header only | + `Origin` must match the site |
| Backup import | Accepted any JSON with two lists; replaced device settings | Size limit, every record validated; device settings kept |
| CSV export | Formulas could run in Excel; used the `xlsx` library | Formulas neutralised; own tiny writer, library removed |
| Errors | Default Flask pages | Generic message, details only in the server log |
| Dependencies | Manual | Weekly Dependabot updates |

### Notes for upgrading
- **You will be asked to log in once again** after the update (the session cookie was renamed to `__Host-et_session`).
- The database upgrades itself on the first start; your data is untouched.
- Keep **Force HTTPS** on. If something stops working because of the new Content-Security-Policy, set `CSP_DISABLE=1`
  in the WSGI file as an emergency switch and tell me what broke.

---

## Version 7

### Fixed
- **Log Transaction on a phone:** the *Date & Time* box overlapped the *Tags* box, and category names were cut off
  ("Sho...", "Tra..."). On narrow screens the date and tags now sit on separate lines and categories are shown in
  2-3 columns, so the full names are readable. Date/time inputs can no longer overflow their column on iPhone.

### Before → After
| Area | Before (Version 6) | After (Version 7) |
|---|---|---|
| Date & Time / Tags on iPhone | Overlapping | Stacked, fully visible |
| Category chips on iPhone | 4 per row, names cut off | 2-3 per row, full names |

---

## Version 6

### Fixed
- **The Send Money / Cash Out / NPSB box did not appear** for a wallet such as "Nagad" that had been created as a *Bank*
  (or any other type) wallet in an earlier version. In Version 5 the box was shown only for wallets of type *Mobile Banking*.
  Now it appears for every wallet of type Mobile Banking, **and** for any wallet whose name or provider is
  bKash, Nagad, Rocket or Upay (also in Bengali: বিকাশ, নগদ, রকেট), whatever its type.

### New
- **Add the charge to a transaction you already logged.** Open the transaction with the pencil button; a box with the
  provider's transaction types appears. Pick one, check the charge, press *Save changes*; the charge is added as a separate
  expense in "Fees & Charges". Useful for entries made before the charge feature existed.

### Before → After
| Area | Before (Version 5) | After (Version 6) |
|---|---|---|
| Wallet named "Nagad" but typed as Bank | No charge box | Charge box shown |
| Transaction logged earlier (no charge) | Charge had to be typed in by hand | Added from the edit form |

### Notes for upgrading
- No database change. Tip: for the cleanest result also set such a wallet's type to *Mobile Banking* (pencil button on the wallet).

---

## Version 5

### New
- **Automatic mobile banking charges.** When the selected wallet is a *Mobile Banking* wallet (bKash, Nagad, Rocket,
  Upay or other), the *Log Transaction* form and the *Transfer* form show a **transaction type** box:
  *Send Money*, *Cash Out* (agent / app, Priyo agent, USSD or ATM, depending on the provider) and *NPSB / Bank transfer*.
  Pick one and the charge is calculated from the amount and saved as a **separate expense** in the category
  **Fees & Charges**, taken from the same wallet. You see "Total leaving the wallet" before you save.
- **The charge can be overwritten** in the form if your actual charge was different (for example a Priyo number, a bundle,
  or a promotion).
- **Editable rates.** Settings has a new *Mobile Banking Charges* section with every rate (% of the amount, or a flat amount per
  transaction), and a "Defaults" button. The rates sync with your account.
- For a cash out into your cash wallet or an NPSB transfer to your bank, use **Transfer Funds** from the mobile banking wallet:
  the transfer moves the money and the charge is added as its own expense.
- The charge is an ordinary transaction, so it can be edited or deleted like any other.

### Default rates (percent of the amount unless stated; check your provider and edit if needed)
| Provider | Send Money | Cash Out | Other cash out | NPSB / bank transfer |
|---|---|---|---|---|
| bKash | Tk 5 (free up to Tk 50) | 1.85% agent | 1.395% Priyo agent, 1.49% ATM | 0.85% |
| Nagad | Tk 5 | 1.25% app | 1.5% USSD | 1.5% |
| Rocket | free | 1.8% agent | 0.9% DBBL ATM | 0.85% |
| Upay | free | 1.4% agent | 0.8% ATM | 0.85% |
| Other | free | 1.8% | | 0.85% |

Rates come from published tariffs and news reports and may be out of date; Rocket and Upay figures are the least certain.
bKash Send Money is free to your five "Priyo" numbers up to Tk 25,000 per month, so set the charge to 0 in that case.

### Before → After
| Area | Before (Version 4) | After (Version 5) |
|---|---|---|
| bKash / Nagad charges | Had to be calculated and entered by hand as a separate expense | Chosen from a list, calculated and saved automatically |
| Different charges per operation | Not supported | Send Money, Cash Out (several kinds), NPSB each have their own rate |
| Rates | None | Editable in Settings, synced |
| Two entries added at once | Possible duplicate ids | Every transaction now gets a unique id |

### Notes for upgrading
- No database change. Existing wallets of type Mobile Banking get the new box automatically; wallets created as "Bank"
  with a bKash name do not (edit the wallet and change its type to Mobile Banking).

---

## Version 4

### Why this release
In Version 2 the edit and delete buttons were added only to the *History* page. The *Home* page (Recent Transactions)
and the wallet details window had no buttons at all, and transfers could not be edited. Version 4 puts edit and delete
everywhere a transaction is shown.

### New
- **Edit and delete on every screen:** Recent Transactions on Home, History, and the transaction list inside a wallet's
  details window. Each row has a pencil (edit) and a trash can (delete). **Tapping a row opens the edit form.**
- **Edit transfers.** Change the *from* wallet, the *to* wallet, the amount, date/time and note. Both sides of the
  transfer and both wallet balances are updated together.
- **Delete from inside the edit form** (red trash button), after a confirmation.
- Home shows a "View all transactions" button when there are more than 5.
- Every transaction field can be changed: title, amount (maths allowed), income/expense, category, wallet
  ("which account I paid from"), date and time, tags and note.

### Before → After
| Area | Before (Version 3) | After (Version 4) |
|---|---|---|
| Home: Recent Transactions | No edit or delete | Edit, delete, tap-to-edit |
| Wallet details list | No edit or delete | Edit and delete per row |
| Transfers | Could only be deleted | Can be edited (wallets, amount, date, note) |
| Delete | Only via the History list | Also inside the edit form |

### Notes for upgrading
- No database change; deploy as usual (see README). After the update, Settings shows "Version 4" at the bottom.
  If it still shows an older number (or none), the old site is still being served: rebuild, `git pull`, Reload.

---

## Version 3

### New
- **Edit wallets.** Pencil button on every wallet card (and inside the wallet details window): change name, bank/provider,
  type, colour (presets or any custom colour), current balance, and "exclude from net balance".
- **Reorder wallets.** Up / down arrows on every wallet move it inside its section.
- **Wallet sections that you can rearrange.** The Wallets page is grouped (Bank Accounts, Mobile Banking, Cash,
  DPS / Fixed Deposit, Savings, Investments, Credit Cards). Move a whole section up or down, for example Savings first.
  Each section shows its own total. The order is saved to your account and syncs to all devices; every wallet picker in the
  app (add transaction, transfer) follows the same order.
- **Mobile banking.** New wallet type "Mobile Banking" with one-tap presets for **bKash, Nagad, Rocket and Upay**
  (brand-style colours), so mobile money is tracked next to your bank money.
- **DPS / Fixed Deposit** wallet type, and Investment is now available in the onboarding wizard too.
- Bank / provider field now suggests common Bangladeshi banks while typing.
- Version label shown in the app (login screen, sidebar, Settings).

### Changed
- Wallet cards: action buttons (move, edit, delete) are always visible, so they also work on a phone (before, delete
  appeared only when hovering with a mouse).
- Creating a wallet uses the same form as editing, with the new types and a custom colour picker.

### Before → After
| Area | Before (Version 2) | After (Version 3) |
|---|---|---|
| Edit a wallet | Not possible (delete and recreate) | Edit name, provider, type, colour, balance, net-balance flag |
| Wallet order | Order of creation, fixed | Move wallets up/down, and move whole sections |
| Wallet types | Bank, Cash, Credit, Savings, Investment | + **Mobile Banking**, + **DPS / Fixed Deposit** |
| bKash / Nagad / Rocket | Had to be created by hand as "Bank" | Dedicated type with quick-pick presets |
| Wallet page layout | One flat grid | Sections with counts and totals |
| Delete wallet on phone | Button hidden (hover only) | Always visible |

### Notes for upgrading
- No database change and nothing to migrate: the new fields are stored inside your existing synced data.
- Existing wallets keep working; they stay in their current type. Edit a wallet to move it to Mobile Banking or DPS.
- Editing a wallet's balance does not create a transaction. It adjusts the wallet's opening balance by the difference,
  so "opening balance + all transactions = current balance" stays true.
- The two new types (`mobile`, `dps`) are unknown to the Android app; a JSON backup exported from here and imported into
  the Android app will show them as plain wallets.

---

## Version 2

### New
- **Edit transactions** in History (pencil button): title, amount (maths allowed, e.g. `120*3+50`), income/expense, category,
  **wallet**, date and time, tags and note. Wallet balances are recalculated, also when you move a transaction to a
  different wallet.
- **Delete transactions** reliably. Deleting one side of a transfer removes both sides and restores both balances.

### Fixed
- The delete button existed but was visible only while hovering with a mouse, so on a phone it could not be used. Edit and
  delete are now always visible. The same fix was applied to wallet delete and the custom-category delete.

### Before → After
| Area | Before (Version 1) | After (Version 2) |
|---|---|---|
| Edit a transaction | Not possible | Full edit form |
| Delete on phone | Button invisible | Always visible |
| Delete a transfer | Removed one side only (balances drifted) | Removes both sides |

---

## Version 1

First web release, built from the open-source desktop app (React UI) with a new Flask backend.

### New
- **Flask + SQLite backend** with login (hashed passwords, brute-force lockout, first account becomes the owner).
- **Sync between devices**: ledger saved on the server, pulled on focus / every 20 s, works offline and syncs later,
  conflict dialog when two devices edited while apart.
- **Phone layout** with bottom tab bar, and **installable PWA** (Add to Home Screen on iPhone).
- GitHub Action that builds the React app into `static_dist/` so PythonAnywhere only needs `git pull`.
- Change password, log out, sync status indicator, custom categories now persist.

### Before → After
| Area | Before (original app) | After (Version 1) |
|---|---|---|
| Where data lives | Only in one browser / one device | On your server, same data everywhere |
| Login | None | Username + password |
| Phone | Desktop layout only | Phone layout, installable |
| Hosting | Desktop (Electron) app | Website on PythonAnywhere |
