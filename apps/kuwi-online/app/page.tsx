import { SetupRequired } from "@/components/setup-required";
import { OnlineLedgerApp } from "@/components/online-ledger-app";

const clerkConfigured = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

const convexConfigured = Boolean(
  process.env.NEXT_PUBLIC_CONVEX_URL && process.env.CLERK_JWT_ISSUER_DOMAIN,
);

export default function HomePage() {
  return clerkConfigured && convexConfigured
    ? <OnlineLedgerApp />
    : <SetupRequired clerkConfigured={clerkConfigured} />;
}
