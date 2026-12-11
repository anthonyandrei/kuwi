import { SetupRequired } from "@/components/setup-required";
import { OnlineLedgerApp } from "@/components/online-ledger-app";

function isConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
    && process.env.CLERK_SECRET_KEY
    && process.env.NEXT_PUBLIC_CONVEX_URL
    && process.env.CLERK_JWT_ISSUER_DOMAIN,
  );
}

export default function HomePage() {
  return isConfigured() ? <OnlineLedgerApp /> : <SetupRequired />;
}
