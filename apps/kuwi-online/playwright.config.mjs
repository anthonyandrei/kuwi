import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.mjs",
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: "http://localhost:4184",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "pnpm --filter @kuwi/online dev",
    url: "http://localhost:4184",
    reuseExistingServer: !process.env.CI,
    env: {
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
      CLERK_SECRET_KEY: "",
      NEXT_PUBLIC_CONVEX_URL: "",
    },
    timeout: 120_000,
  },
});
