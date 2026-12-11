import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "edge-runtime",
    include: ["tests/convex-boundary.test.ts"],
    fileParallelism: false,
  },
});
