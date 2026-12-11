# Kuwi

Kuwi has a local finance app and an online replacement in its first delivery
stage. The local app works without an account. The online app uses Clerk sign-in
and a Convex ledger so the same user can continue on another device.

## Run the app

Install the dependencies from the repository root:

```sh
pnpm install
```

For the Expo web development server, run:

```sh
pnpm --filter @kuwi/app start
```

Open the local URL printed by Expo.

## Run Kuwi online

The online app is in `apps/kuwi-online`. It requires Clerk and Convex settings.
Follow [its setup guide](apps/kuwi-online/README.md), copy
`apps/kuwi-online/.env.example` to `apps/kuwi-online/.env.local`, and add the
project values before starting the dev server. Then run:

```sh
pnpm --filter @kuwi/online dev
```

Open <http://127.0.0.1:4184>. The local app remains available while the online
replacement gains the remaining finance workflows.

To try the built app, including its offline support, build and serve the static
export:

```sh
pnpm --filter @kuwi/app build
node apps/kuwi/scripts/serve.mjs
```

Then open <http://127.0.0.1:4183>. Stop the server with Ctrl+C.

## Project commands

- `pnpm check` runs lint, TypeScript, builds, and browser tests for both apps.
- `pnpm test` runs the product browser tests. Build the app first with
  `pnpm --filter @kuwi/app build`.

See [the app README](apps/kuwi/README.md) for test setup, storage details,
iOS Simulator notes, and deployment instructions.
