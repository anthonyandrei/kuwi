# Kuwi

Kuwi tracks personal spending in a browser. The Next.js app uses Clerk for
sign-in and Convex for the ledger.

## Run locally

Use Node.js 24 and the pnpm version pinned in [package.json](package.json).

```sh
pnpm install
pnpm dev
```

Open [the development preview](http://localhost:4184/preview) to try Grove with
sample accounts, expenses and budgets. Changes live in memory until reload.
Production builds return 404 for this route.

## Kuwi online

1. Create a Clerk application and a Convex deployment for Kuwi.
2. Add a Clerk JWT template named `convex`. Configure Convex to trust the
   Clerk issuer domain with the application ID `convex`.
3. Copy [.env.example](.env.example) to `.env.local` at the repository root.
   Set the Clerk publishable key, Clerk secret key, Convex deployment URL and
   Clerk JWT issuer domain. Set the issuer domain in the Convex deployment
   environment too. Keep secret keys out of `NEXT_PUBLIC_` variables.
4. Run `pnpm exec convex dev` and `pnpm dev` in separate terminals.
5. Open [Kuwi](http://localhost:4184/), sign in and complete profile and
   account setup. Each user starts with an empty ledger.

The app shows a setup message if Clerk or Convex settings are missing.

Convex reads the Clerk identity from `ctx.auth` and checks ownership of
expense and category references before writing. Setup and expense mutations
are atomic. Balances come from opening adjustments and posted expenses.

## Verification

Install Chromium with `pnpm exec playwright install chromium`. Stop the local
dev server before `pnpm check` so browser tests can start with blank credentials.
The check runs lint, TypeScript, a production build and `pnpm test`. Run
`pnpm test:unit` for ledger and Convex tests or `pnpm test:e2e` for browser
tests covering missing configuration and the sample ledger.

To verify cross-device access with live services, sign in as the same user
in two isolated browser profiles. Complete setup and save an expense in the
first. The second should show the expense and updated balance without
repeating setup. Sign out in one profile and confirm its ledger disappears.
A new Clerk user should see an empty ledger.

## Deployment

Use `pnpm start` to run the production build locally. On Vercel, use the
Next.js preset and the repository root as the Root Directory. Configure
the production environment and publish the matching Convex schema and
functions before serving the app.

See [product scope](docs/product-scope.md), [the Convex schema](convex/schema.ts),
[Grove](DESIGN.md) and [the client retirement decision](docs/adr/0010-retire-the-local-client.md).
