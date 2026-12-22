---
status: accepted
---

# Build the online replacement with Next.js

Accepted: 2026-12-12

[ADR-0010](0010-retire-the-local-client.md) supersedes the parallel rollout.

Kuwi needs a browser app that opens the same ledger on different devices. Build
the online replacement in `apps/kuwi-online` with Next.js, Clerk sign-in, and a
Convex ledger. Require an internet connection for this app. Each ledger starts
empty and belongs to the authenticated Clerk identity. Home Screen installation
is optional.

The first delivery stage covers sign-in, profile and first-account setup,
account creation, expense entry, and reactive balance updates. Keep the current
local app available until the online app covers account management, expenses
and income, activity history, transfers, budgets, and backup and restore. Do
not migrate local SQLite records into the online ledger.

Convex is the source of truth for online financial data. Derive ownership from
the verified identity inside every public function and validate referenced
records against that owner. Keep related writes atomic and use stable operation
IDs for retries. Preserve strict third normal form and derive balances from
canonical activity.

This decision supersedes [ADR-0008](0008-use-expo-for-the-pwa-client.md) for the
online replacement. It revises [ADR-0007](0007-deliver-kuwi-as-a-pwa.md) by
making regular browser use the supported online path. The existing Expo app
remains the local app during the staged migration.

Clerk and Convex project setup and deployment are separate operational tasks.
This decision does not authorize a production deployment.
