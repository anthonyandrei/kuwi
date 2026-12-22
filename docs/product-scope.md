# Kuwi scope

Updated: 2026-12-12

## Confirmed direction

Build for Anthony's own use on iPhone and desktop browsers. The Next.js app
requires internet access and Clerk authentication. Convex stores a fresh ledger
for each identity. See [ADR-0009](adr/0009-build-the-online-replacement-with-nextjs.md)
and [ADR-0010](adr/0010-retire-the-local-client.md).

Use the [Grove design system](../DESIGN.md) and [product brief](../PRODUCT.md).
Review interactions at phone widths. Keep the operating budget at ₱0/month
and evaluate paid AI separately. Invited testers may follow.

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

The [web app](../README.md) supports profile setup and
Debit, Assets and Credit accounts. People can choose a Philippine provider,
customize the name and log expenses. Home shows net worth per currency and
seven days of spending in the preferred currency. Activity searches the full
expense history and displays 100 matches at a time. People can undo a new
expense from its confirmation or edit a saved expense in Activity. Wallet
shows account details and supports account creation.

The development preview uses sample data, including monthly budgets. Persistent
budgets, income, planned transactions, transfers and backup/restore remain open.
Cross-device acceptance requires two signed-in browser profiles.

## Data rules

Keep canonical records in strict third normal form. Reference accounts and
categories by ID and validate ownership on the server. Store the provider ID
separately from the account nickname. Derive balances from opening adjustments
and posted transactions. Keep totals separate by currency.

Use stable operation IDs to make retries safe. Commit related writes together
in a Convex mutation. See [ADR-0006](adr/0006-require-3nf-and-acid.md).
