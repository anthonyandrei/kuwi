# Kuwi

Kuwi is a local-first personal finance app. It runs in your browser and does not
require an account.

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

To try the built app, including its offline support, build and serve the static
export:

```sh
pnpm --filter @kuwi/app build
node apps/kuwi/scripts/serve.mjs
```

Then open <http://127.0.0.1:4183>. Stop the server with Ctrl+C.

## Project commands

- `pnpm check` runs lint, TypeScript, build, and browser tests.
- `pnpm test` runs the product browser tests. Build the app first with
  `pnpm --filter @kuwi/app build`.

See [the app README](apps/kuwi/README.md) for test setup, storage details,
iOS Simulator notes, and deployment instructions.
