# Kuwi

Kuwi tracks personal spending in a browser. The Next.js app lives in
[apps/kuwi-online](apps/kuwi-online/README.md).

## Run locally

Use Node.js 24 and the pnpm version pinned in the root package manifest.

```sh
pnpm install
pnpm dev
```

Open [the development preview](http://localhost:4184/preview) to try Grove with
sample accounts, expenses and budgets. Changes live in memory until reload.
Production builds return 404 for this route.

## Kuwi online

Follow the [Clerk and Convex setup](apps/kuwi-online/README.md) to use your
own ledger at [localhost:4184](http://localhost:4184/). Start Convex alongside
the web server with `pnpm --filter @kuwi/online exec convex dev`.

## Verification

Install Chromium with `pnpm exec playwright install chromium`. Stop the local
dev server before `pnpm check` so browser tests can start with blank credentials.
The check runs lint, TypeScript, a production build, ledger and Convex tests,
and browser tests. Use `pnpm start` to run the production build.

For Vercel, select the Next.js preset and set the project root to
`apps/kuwi-online`. Configure the production environment and publish the
matching Convex schema and functions before serving the app.

See [product scope](docs/product-scope.md), [Grove](DESIGN.md), and
[the client retirement decision](docs/adr/0010-retire-the-local-client.md).
