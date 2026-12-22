# Kuwi

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anthony is the first user, tracking his own money on an iPhone. Invited testers
may follow. Broader audiences and shared-account roles are not yet defined.

## Product purpose

Help Anthony log an expense quickly on his phone and see the same balances
on his computer. Make accounts easy to recognize by their Philippine bank or
e-wallet logos. Keep each currency separate.

## Operating context

Kuwi runs in the browser and requires Clerk sign-in and an internet connection.
The Next.js app stores each person's ledger in Convex. New users choose their
name, main currency, first account and opening balance. Home Screen installation
is optional. Native widgets and Watch apps are outside the current scope.

## Capabilities and constraints

Home, Activity, Wallet and expense entry use the signed-in ledger. The
development preview adds sample budgets. See [product scope](docs/product-scope.md)
for delivery gaps and [ADR-0010](docs/adr/0010-retire-the-local-client.md)
for the decision to retire Expo before feature parity.

## Grove for the online app

Anthony chose Grove on 2026-12-12 for the Next.js app. Follow the
[design system](DESIGN.md) for visual and interaction decisions. The
[screen prototype](prototypes/grove-flow.html) explores how the screens fit
together. The guidance below includes planned interactions.

### Kuwi the koala

The app and its koala share the name Kuwi. Use [Canopy](prototypes/kuwi-canopy.svg)
on Home and for animated reactions. The seated pose and expressive face read
well against the trees. Use [Sprout](prototypes/kuwi-koala.svg) for icons and
small badges. Reserve the [painted portrait](prototypes/kuwi-welcome.png) for
large, occasional illustrations such as the first welcome. Its brushwork gets
lost at small sizes. All three share blue-gray fur, cream ears, peach cheeks,
green leaves and a golden satchel. The [original studies](prototypes/kuwi-koala-studies.png)
show an earlier palette.

The [Home prototype](prototypes/grove-hills.html) shows eucalyptus trees,
layered hills, drifting clouds and fireflies at night. Keep the scenery below
the balance. Vary the light with the time of day and use occasional weather
changes for atmosphere. Kuwi can wave after setup,
nod after a confirmed save or celebrate a savings milestone. Keep reactions
brief and occasional. Never express disapproval about spending. Keep the
mascot out of transaction forms and use still poses for reduced motion.

### Daily tracking

On desktop, keep navigation and account balances in the left sidebar. Use
the center for the current view and the right panel for expense entry.
Preserve a draft while the user checks Activity or Wallet. The
[responsive prototype](prototypes/grove-hills.html) also shows the phone
layout at smaller widths.

Use system type on a warm, light background with forest text and lime for
primary actions. Give the largest type to net worth, with a separate total
for each currency. Keep the greeting small. Below the balance, let people
reorder or hide accounts, spending, recent activity, upcoming payments and
budgets. Group activity by date and keep amounts aligned for scanning.

Show branded account cards on Home by default, with a compact option. Wallet
uses compact rows with account details on demand. Make Philippine banks,
digital banks, e-wallets and card issuers searchable during setup. A preset
supplies a logo, name, currency and suggested account type. Keep the provider
when someone renames an account so they can recognize it without uploading an
image. Keep custom accounts available. The prototype has six providers.

The [daily-use prototype](prototypes/grove-daily.html) explores a calculator
keypad for expenses, recent categories and quick account switching. Activity
supports search, account and category filters, and a calendar with month
navigation. Budgets show the remaining amount alongside the share of the
cycle elapsed. Celebrate a completed cycle within budget without judging
overspending. Follow the device appearance by default and let people choose
light or dark mode in Settings. Use deep forest surfaces and softer lime in
dark mode.
