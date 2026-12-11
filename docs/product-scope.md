# Kuwi scope

Updated: 2026-12-12

## Confirmed direction

Kuwi has two web apps during a staged migration. The local Expo PWA keeps
offline access and its existing finance workflows. The online replacement uses
Next.js, Clerk, and Convex for cross-device access. See
[ADR-0009](adr/0009-build-the-online-replacement-with-nextjs.md).

- Build for Anthony's personal use first, then consider invited testers.
- Keep the current app available as an installable PWA while the online
  replacement gains the existing finance workflows. The online app supports
  regular browser use; Home Screen installation is optional.
- Design an original interface inspired by Wise and Revolut. Tarsi parity was
  retired because public reference material is too limited to verify it reliably.
- Use Kuwi as the project name.
- Use Expo, React Native Web, Expo Router, and Reanimated for the local app.
  Use Next.js, Tailwind CSS, and shadcn/ui for the online replacement.
  See [the client-stack decision](adr/0008-use-expo-for-the-pwa-client.md) and
  [the online app decision](adr/0009-build-the-online-replacement-with-nextjs.md).
- Use the validated SQLite/WASM release with OPFS SAHPool for the first Expo
  build. The disposable probe passed desktop checks and Anthony's physical
  iPhone checks. Repeat validation on the integrated finance app before using
  real data. See [the results](pwa-storage-test-results.md).
- Keep tracking and quick entry usable offline in the local app. The online
  app requires a connection. The AI implementation and provider remain open.
- Start with a ₱0/month operating budget. Evaluate paid AI separately before
  enabling it.
- Allow local use without signing in. Require an account only when enabling
  cloud features.
- Keep the local ledger in SQLite/OPFS. The online app stores a separate ledger
  in Convex and does not synchronize local records into it.
- Require Clerk sign-in for online ledger access.
- Require strict third normal form (3NF) for the logical source-data schema
  and ACID transactions for related database writes. See
  [the data integrity decision](adr/0006-require-3nf-and-acid.md).
- Use Convex for cloud data, following Anthony's preference for its reactive
  workflow and concern about Supabase Free inactivity pausing. See
  [the database decision](adr/0003-use-convex-for-cloud-data.md).
- Deliver the online replacement in stages, starting with sign-in, account
  setup, and expense entry. Keep the local app available until the replacement
  covers account management, expense and income tracking, activity, transfers,
  budgets, and backup and restore.
- Start with fresh data. Anthony has no existing Tarsi data to migrate.
- Include onboarding and initial data setup in the first usable build.
- Keep the app UI mascot-free, and use the original koala mascot only for the
  PWA home-screen icon.
- Use Wallet consistently for the tab and screen. Show a current net worth
  snapshot above the existing account groups, with a breakdown of what the user
  has and owes and separate totals for mixed currencies. See the
  [glossary](../GLOSSARY.md#language).
- For the Home/Wallet interface pass, check layout and animation in phone-size
  browser viewports. Anthony will provide feedback when he opens the app on his
  iPhone; a separate iPhone or Simulator visual/animation test pass is not
  required. Other issues retain their own storage and device-acceptance scope.

## Decisions still open

- Storage acceptance for later finance workflows, sync behavior, and AI services.
- Detailed screen flows, animation behavior, and initialization rules.
- Typography and tagline.

## Reference and evidence

- [Tarsi official features](https://www.tarsi.cloud/features)
- [Tarsi guide](https://www.tarsi.cloud/guide)
- [Tarsi Cloud](https://www.tarsi.cloud/cloud)
- [Tarsi for iPhone](https://apps.apple.com/us/app/tarsi-budget-tracker/id6760278399)

Public product documentation establishes advertised capabilities. Static traces
now cover parts of onboarding, initial account setup, expense posting, transfers,
and animation settings. See [the recovered behavior reference](tarsi-behavior-reference.md).
The [visible iPhone 2.5.9 onboarding](tarsi-iphone-onboarding.md) has now been
observed. Additional [Home and Wallet screenshots](tarsi-home-wallet-screenshots.md)
establish layout and labels, with version and interactions unverified.
These materials record earlier design research.

The configured REA connection could not start. The check
`mcporter --config /Users/drei/.mcporter/mcporter.json list rea --json`
reported `offline` with `spawn rea ENOENT`; its launcher is `rea mcp`.
The investigation now uses a CLI fallback; see
[reverse-engineering findings](tarsi-reverse-engineering.md).

## Current implementation

The app in `apps/kuwi` implements local onboarding, accounts, expenses, income,
planned transaction logging, offline cross-currency transfers, category budgets,
and backup/restore. Recovered Tarsi budget and transfer rules come from static web
code. Browser validation passes in Chromium and disk-backed WebKit. iPhone
acceptance for finance workflows remains pending. Anthony selected Vercel and
authorized deployment on 2026-11-07. The deployed app is https://kuwi-ten.vercel.app.
Browser persistence journeys and HTTPS setup/offline checks passed; see [the
app README](../apps/kuwi/README.md) for coverage and limits. Physical iPhone
installation, full offline reopening, and populated Safari ownership handoff
passed for setup. An iOS 27.2 iPhone simulator completed setup with the
software keyboard and custom number pad. Setup transitions worked; identical
Tarsi animation timing is not established. Home, grouped Wallet, and the
remaining finance workflows are outstanding. The Cloudflare storage probe
remains separate.

The app in `apps/kuwi-online` provides sign-in, initial profile and account
setup, account creation, expense entry, and reactive Convex balances. It starts
with an empty ledger and does not import SQLite data. Clerk and Convex projects
have not been provisioned for it, so the same-user two-browser journey and
separate-user isolation are unverified. The local app remains available until
the online app covers its account, transaction, transfer, budget, and recovery
workflows.

## Data rules

Keep each current fact in one canonical record and refer to it by ID. For
example, transactions can reference an account and category without copying
their editable names into every transaction. Convex supports references through
[document IDs](https://docs.convex.dev/database/document-ids).

Use strict 3NF for the logical source-data schema locally and in Convex. Define
keys and dependencies explicitly. Convex references can represent these
relationships, but document storage does not enforce 3NF automatically.
Role permissions still require separate authorization rules.

Normalization reduces inconsistent copies but does not prevent duplicate
transaction creation during retries. Sync also needs stable operation IDs,
reference validation, and atomic writes. Convex
[mutations](https://docs.convex.dev/functions/mutation-functions) commit their
database changes together or roll them back. The precise sync protocol remains
undecided. The local store and Convex have separate transaction boundaries; a local
write and its later cloud synchronization are not one ACID transaction.
