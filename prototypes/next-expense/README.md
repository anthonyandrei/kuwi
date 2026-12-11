# Kuwi expense entry prototype

A web-only comparison screen built with Next.js, Tailwind and the shadcn/ui Button and Input. It reuses Kuwi's SQLite worker and database client with a separate scratch ledger. The demo starts with ₱2,500.00 in Cash. Use test data.

From this directory, install with `pnpm --ignore-workspace install`, then run `pnpm --ignore-workspace run build` and `node serve.mjs`. Open http://127.0.0.1:4191. Wait for "Ready to reopen offline" before testing with the network disabled.
