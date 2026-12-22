import Link from "next/link";
import { AuthControls } from "@/components/auth-controls";

export function SetupRequired({ clerkConfigured = false }: { clerkConfigured?: boolean }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-5 py-12">
      <section className="w-full rounded-3xl border border-input bg-background p-7 shadow-sm sm:p-10">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary">Kuwi online</p>
          {clerkConfigured && <AuthControls />}
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Connect your ledger</h1>
        <p className="mt-3 leading-7 text-muted-foreground">
          {clerkConfigured
            ? <>Sign-in is ready. Add the Convex settings to <code>.env.local</code>, then restart the web app.</>
            : <>Add the Clerk and Convex settings to <code>.env.local</code>, then restart the web app.</>}
        </p>
        <p className="mt-5 text-sm text-muted-foreground">
          The setup steps are in the Kuwi online section of the repository README.
        </p>
        <Link className="mt-7 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline" href="https://clerk.com/docs/quickstarts/nextjs" target="_blank" rel="noreferrer">
          Clerk setup guide
        </Link>
        {process.env.NODE_ENV === "development" && (
          <Link href="/preview" className="block font-semibold text-primary">Explore sample accounts</Link>
        )}
      </section>
    </main>
  );
}
