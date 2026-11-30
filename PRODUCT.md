# Kuwi

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anthony is the first user, tracking his own money on an iPhone. Invited testers
may follow. Broader audiences and shared-account roles are not yet defined.

## Product purpose

Kuwi is an installable personal finance PWA for daily tracking and quick entry.
Success requires reliable saves,
offline reopening, and a usable experience on the physical iPhone.

This record applies across the repository. The detailed accepted scope and
implementation status live in [docs/product-scope.md](docs/product-scope.md);
the first usable stage is defined in
[docs/specs/first-usable-pwa.md](docs/specs/first-usable-pwa.md). Read those
documents and the relevant [ADRs](docs/adr/) before changing product behavior
or architecture.

## Positioning

The product is built for Anthony's use first, with core tracking available
offline and without an online account.
No broader market differentiation or commercial offer has been established.

## Operating context

- Prioritize iPhone Safari and installation on the Home Screen. Native Apple
  widgets, Watch apps, and other OS integrations are outside this delivery;
  no future native app is committed.
- Start with fresh data. Anthony has no existing Tarsi records to migrate.
  Onboarding collects a preferred name, main currency, first account, and
  opening balance.
- Daily local use requires no sign-in. Require an account only when enabling
  cloud features.
- Safari and the installed Home Screen app have separate local stores. Treat
  this distinction as part of setup and data continuity.
- Begin with a ₱0/month operating budget. Evaluate paid AI separately before
  enabling it.

## Capabilities and constraints

The first usable stage covers onboarding, accounts, expenses, income,
transfers, budgets, and backup/restore.

The app in `apps/kuwi` implements local onboarding, accounts, expenses,
ordinary income, offline cross-currency transfers, category budgets, and
backup/restore. These workflows use local SQLite storage. Browser validation
passes in Chromium and disk-backed WebKit. Physical iPhone acceptance for
finance workflows remains pending. The grouped Wallet is in place, and the net
worth snapshot is planned. Clerk and Convex are not provisioned.

Use the accepted Expo, React Native Web, Expo Router, and Reanimated client.
Keep durable local data in SQLite/WASM with OPFS SAHPool. Convex is the selected
cloud data service, and Clerk is the selected cloud authentication service.
The disposable storage probe in `prototypes/storage-pwa` is separate from the
product.

Preserve strict third normal form for logical source data and ACID transactions
for related writes within each database. Local writes and later cloud sync
have separate transaction boundaries. Saves, retries, migrations, and failures
must preserve existing data and avoid partial or duplicate financial records.

### Open decisions and acceptance

- The sync protocol and conflict policy remain open.
- AI implementation and provider remain open. Published Tarsi capabilities
  do not establish Kuwi's implementation or offline AI behavior.
- The Home/Wallet interface pass uses phone-size browser checks for layout
  and animation. Anthony will give feedback during his own iPhone use; this pass
  does not require a separate iPhone or Simulator visual/animation test session.
  See [the original interface specification](docs/specs/home-wallet-mascot-motion.md).
- Physical iPhone installation, full closure and offline reopening, storage
  ownership, and keyboard requirements remain governed by their owning issues.
  The Home/Wallet testing decision does not close those issues.

## Brand commitments

Use the Kuwi name. Draw on Wise and Revolut for an original interface, with
clear currency labels, legible balances, and visible breakdowns. Earlier Tarsi
research is historical reference. Keep the app UI mascot-free, and use the
original koala mascot only for the PWA home-screen icon.

On 2026-11-22, Anthony chose Ink and clay with Wise-inspired styling (variant 5,
`ink-wise`) as the migration target after comparing the prototypes on Home and
Wallet. Use the warm paper and clay palette in light and dark mode, Figtree for
headings and prominent amounts, and Inter for interface text. Rounded summaries
give the main amount a clear focal point, and simple divider-led lists keep
activity and balances easy to scan. See the [style prototype](prototypes/kuwi-style-prototype.html).

Keep the Wallet name across navigation and the screen. Put the current net worth
snapshot above the existing account groups, with a breakdown of what the user
has and owes. Show separate totals for mixed currencies. See [Net worth](GLOSSARY.md#language).

### Home

- Lead with spending this week and show the date range.
- Show recent activity with the entry name, amount, and account. Show a new
  entry in the feed after it saves.
- On phone-sized screens, place a labeled **Add transaction** button in a
  lower-right overlay above the bottom navigation and safe area. Leave enough
  scroll space for the final activity row to clear the button.
- On wider browser screens, place **Add transaction** at the right of the Home
  header.

## Evidence on hand

- [Observed iPhone onboarding](docs/tarsi-iphone-onboarding.md) records the
  verified 2.5.9 setup sequence and distinguishes native observations from
  recovered web behavior.
- [Home and Wallet screenshots](docs/tarsi-home-wallet-screenshots.md) establish
  visible layouts and labels; their version and interactions are unverified.
- [Recovered behavior](docs/tarsi-behavior-reference.md) and
  [artifact investigation](docs/tarsi-reverse-engineering.md) provide supporting
  evidence. Recovered bundles and Tarsi artwork are reference material;
  original buildable source and reuse permission have not been established.
- [Storage probe results](docs/pwa-storage-test-results.md) and the
  [app README](apps/kuwi/README.md) record validation and its limits. Full visual
  acceptance on a physical iPhone remains pending.

## Product principles

- Keep everyday tracking usable offline and independent of cloud sign-in.
- Make successful saves trustworthy and failures visible.
- Design around Kuwi's own workflows and identity.
- Deliver usable stages and distinguish implemented features from planned work.
