---
status: accepted
---

# Retire the local client

Accepted on 2026-12-12.

Anthony confirmed that nobody uses the local app yet. There are no active
ledgers to move. Retire the Expo client immediately and use the Next.js app
in `apps/kuwi-online` for all product work. Start each new ledger empty.
Keep sample data in memory and restrict the preview to development.

This supersedes the parallel rollout in [ADR-0009](0009-build-the-online-replacement-with-nextjs.md)
and the local client requirements in ADRs 0001, 0004, 0007 and 0008.
Clerk identity, Convex ownership and the data integrity rules still apply.
The storage probe remains an independent research artifact.

This leaves a gap until income, transfers, planned transactions, budgets
and recovery are available online. The new app requires a connection.
Hosting configuration and deployment are separate operations.
