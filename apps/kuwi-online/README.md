# Kuwi online

This Next.js app is the cross-device replacement in its first delivery stage.
It requires a Clerk sign-in and a working Convex connection. It starts with an
empty ledger. Account setup, Debit/Assets/Credit accounts, expense entry, and
reactive balance updates are implemented here. The existing local app remains
available until the online app covers its finance workflows.

## Configure Clerk and Convex

1. Create a Clerk application and a Convex deployment for Kuwi.
2. Add a JWT template in Clerk with the name `convex`, and configure Convex to
   trust the issuer domain for that Clerk application with the application ID
   `convex`.
3. Copy `.env.example` to `apps/kuwi-online/.env.local` before starting or
   building the app. Set the Clerk publishable key, Clerk secret key, Convex
   deployment URL, and Clerk JWT issuer domain. Configure the issuer domain in
   the Convex deployment environment too.
4. Run the app and Convex development process in separate terminals from the
   repository root:

   ```sh
   pnpm --filter @kuwi/online exec convex dev
   pnpm --filter @kuwi/online dev
   ```

5. Open <http://127.0.0.1:4184>, create a user, and complete the first-run
   profile and account setup.

The app shows a setup message when its Clerk or Convex settings are missing.
Do not commit `.env.local` or put secret keys in `NEXT_PUBLIC_` variables.

## Verify cross-device access

Use two isolated browser profiles. Sign in as the same user in each profile.
Complete setup and save an expense in the first. The second profile should show
the expense and updated account balance without repeating setup. Then sign out
in one profile and confirm its ledger is no longer visible. A second Clerk user
must see an empty ledger.

The ledger is private to the Clerk identity. Convex queries and mutations read
the identity from `ctx.auth`; clients do not supply an owner ID. Expense and
category references are checked against that owner before writes. Related
profile, account, opening-balance, category, expense, and retry-receipt writes
are atomic Convex mutations. Balances are derived from opening adjustments and
posted expense rows.

## Commands

```sh
pnpm --filter @kuwi/online lint
pnpm --filter @kuwi/online typecheck
pnpm --filter @kuwi/online test
pnpm --filter @kuwi/online test:e2e
pnpm --filter @kuwi/online build
```

The browser test checks the missing-configuration page. The cross-device
journey requires working Clerk and Convex projects and is not part of the
automated local suite.
