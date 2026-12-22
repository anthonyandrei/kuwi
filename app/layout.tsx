import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/providers";
import "./globals.css";
import "./grove.css";

export const metadata: Metadata = {
  title: "Kuwi",
  description: "Your personal ledger, available wherever you sign in.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
