"use client";

import { UserButton, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function AuthControls() {
  const { isLoaded, isSignedIn } = useUser();

  if (!isLoaded) return null;
  if (isSignedIn) return <UserButton />;

  return (
    <nav aria-label="Authentication" className="flex items-center gap-2">
      <Button asChild variant="outline">
        <Link href="/sign-in">Sign in</Link>
      </Button>
      <Button asChild>
        <Link href="/sign-up">Create an account</Link>
      </Button>
    </nav>
  );
}
