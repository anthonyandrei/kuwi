import { SignUp } from "@clerk/nextjs";
import { SetupRequired } from "@/components/setup-required";

export default function SignUpPage() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) {
    return <SetupRequired />;
  }
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <SignUp routing="path" path="/sign-up" />
    </main>
  );
}
