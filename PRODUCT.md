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
backup/restore. Home and Wallet show balances grouped by currency, and the
browser UI uses the local ledger commands. These workflows use local SQLite
storage. Browser validation runs in Chromium and disk-backed WebKit. Physical
iPhone acceptance for finance workflows remains pending. Clerk and Convex are
not provisioned.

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
- Issue #18 updates the Home, Wallet, and Budgets interface using phone-size
  browser checks. Anthony can give feedback during his own iPhone use; this pass
  does not require a separate iPhone or Simulator visual/animation test session.
  The prior direction is recorded in the
  [historical interface specification](docs/specs/home-wallet-mascot-motion.md).
- The daily-use interface pass starts with quick expense entry and applies the
  resulting interaction patterns across the shipped flows. Review the layout
  and interactions at a phone-size browser viewport.
- Physical iPhone installation, full closure and offline reopening, storage
  ownership, and keyboard acceptance are tracked in their owning issues.

## Brand commitments

Use the Kuwi name. Draw on Wise and Revolut for an original interface, with
clear currency labels, legible balances, and visible breakdowns. Earlier Tarsi
research is historical reference.

The 2026-11-22 Ink and clay direction was replaced by the interface in issue
#18. Use the lime `#9FE870` and forest `#163300` palette, a light ground of
`#F5F7F0`, and dark ground and surface colors `#182218` and `#222E21`. Use the
system font. The original koala greets users on Home and peeks above the Wallet
and Budgets navigation. Honor reduced-motion preferences. Follow the
[green prototype](prototypes/kuwi-green-prototype.html).

Keep the Wallet name across navigation and the screen. Put the current net worth
snapshot above the existing account groups, with a breakdown of what the user
has and owes. Show separate totals for mixed currencies. See [Net worth](GLOSSARY.md#language).

### Home, Activity, Wallet, and Budgets

- Home leads with net worth grouped by currency, then recent activity and
  spending details. Keep the currency code beside each amount.
- Show each activity entry's name, amount, and account. A saved entry appears
  in the feed after the existing local write succeeds.
- Wallet keeps the grouped account list and per-currency net worth breakdown.
  Provide one **Add wallet** action.
- Budgets keep their current calculations and progress displays.
- Use a floating frosted navigation pill for Home, Activity, Wallet, and
  Budgets, with a separate circular **Add transaction** button and enough
  scroll space above it.
- Keep the Home koala greeting brief. On Wallet and Budgets, the koala rises and
  settles with both ears visible and its paws resting on the rim of the
  navigation pill, clear of controls. Use a still pose with reduced motion.

### Forms and feedback

- Give full-screen forms one close icon at the top right. Use a back chevron
  to move up a navigation level and a labeled Cancel in destructive
  confirmations. Closing an edited form asks whether to keep editing or
  discard changes. An untouched form closes immediately.
- Remove buttons that duplicate a visible navbar destination and subtext that
  repeats what the screen already says.
- Use icon-only buttons with accessible names for familiar actions such as
  Back, Close, Add, and Edit. Use an icon and a visible label when the action
  needs context, as with **Save expense**, **Transfer between accounts**, and
  **Export backup**. Use text alone when an icon adds no meaning, as with
  **Cancel** and **Skip introduction**. Keep visible labels on the main
  navigation destinations.
- In quick expense entry, put the amount first. Put the selected account,
  category, and date directly below as editable rows, keep the note optional,
  and keep **Save expense** reachable while entering an amount.
- Show a brief success toast after saving. For quick entry, return to the
  originating screen. Show action failures where they can be addressed and
  retain form values so the user can retry.

### Settings and recovery

- Open app Settings from a gear in the Home header. Keep wallet organization in
  Wallet and the budget cycle in Budgets.
- Put **Backup and restore** in **Settings → Data & recovery**. Put manual
  technical controls in **Advanced** if an operation requires user action.
  Kuwi handles routine storage automatically and explains actionable failures
  in plain language.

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
