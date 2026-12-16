# Changelog

All releases of **Expense Tracker Web**. Each release is numbered *Version 1, Version 2, Version 3 ...*
(the same number appears in the zip file name, in `frontend/src/version.ts`, in `app.py` and inside the app on the
login screen, in the sidebar and at the bottom of Settings).

| Release | Headline |
|---|---|
| **Version 3** | Edit and reorder wallets, mobile banking (bKash, Nagad, Rocket, Upay), DPS, rearrangeable wallet sections |
| **Version 2** | Edit and delete transactions (buttons visible on phones too) |
| **Version 1** | First web release: Flask + SQLite backend, login, cross-device sync, installable phone app |
| *Before* | Open-source desktop/Android app (single device, no login, data only in the browser) |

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
